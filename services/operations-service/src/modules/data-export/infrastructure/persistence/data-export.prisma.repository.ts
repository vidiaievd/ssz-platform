import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EXCHANGES, OPS_EVENT_TYPES, type BaseEvent, type DataExportReadyPayload } from '@ssz/contracts';
import type { DataExport as DataExportRow, Prisma } from '../../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { recordAdminAction } from '../../../../infrastructure/audit/record-admin-action.js';
import type { AdminAuditEntry } from '../../../../shared/application/admin-audit.js';
import type {
  DataExport,
  DataExportFailure,
  DataExportStatus,
  DataExportTrigger,
} from '../../domain/data-export.js';
import type {
  IDataExportRepository,
  ReadyArchive,
  RequestOutcome,
} from '../../domain/data-export.repository.js';

export function toDomain(row: DataExportRow): DataExport {
  return {
    id: row.id,
    userId: row.userId,
    status: row.status as DataExportStatus,
    trigger: row.trigger as DataExportTrigger,
    requestedAt: row.requestedAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    expiresAt: row.expiresAt,
    archiveAssetId: row.archiveAssetId,
    sizeBytes: row.sizeBytes,
    fileAssetIds: row.fileAssetIds,
    failure: (row.failure as DataExportFailure | null) ?? null,
  };
}

/** The user's latest request that holds the button back: not failed, made by the user (not support). */
const COUNTING = { status: { not: 'failed' }, trigger: 'user' } as const;

@Injectable()
export class DataExportPrismaRepository implements IDataExportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async request(
    userId: string,
    trigger: DataExportTrigger,
    refuseUntil: (latestCounting: DataExport | null) => Date | null,
  ): Promise<RequestOutcome> {
    return this.prisma.$transaction(async (tx) => {
      // Two taps at once: the second waits here and then sees the first one's row.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`data-export:${userId}`}, 0))`;
      const latest = await tx.dataExport.findFirst({
        where: { userId, ...COUNTING },
        orderBy: { requestedAt: 'desc' },
      });
      const until = refuseUntil(latest ? toDomain(latest) : null);
      if (until) return { refused: { nextAllowedAt: until } };
      const created = await tx.dataExport.create({ data: { userId, trigger, status: 'pending' } });
      return { created: toDomain(created) };
    });
  }

  async findById(id: string): Promise<DataExport | null> {
    const row = await this.prisma.dataExport.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async findLatest(userId: string): Promise<DataExport | null> {
    const row = await this.prisma.dataExport.findFirst({ where: { userId }, orderBy: { requestedAt: 'desc' } });
    return row ? toDomain(row) : null;
  }

  async findLatestCounting(userId: string): Promise<DataExport | null> {
    const row = await this.prisma.dataExport.findFirst({
      where: { userId, ...COUNTING },
      orderBy: { requestedAt: 'desc' },
    });
    return row ? toDomain(row) : null;
  }

  async claimNext(now: Date): Promise<DataExport | null> {
    const claimed = await this.prisma.$queryRaw<Array<{ id: string }>>`
      UPDATE data_exports SET status = 'collecting', started_at = ${now}
      WHERE id = (
        SELECT id FROM data_exports WHERE status = 'pending'
        ORDER BY requested_at ASC LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id`;
    const id = claimed[0]?.id;
    return id ? this.findById(id) : null;
  }

  async markReady(id: string, archive: ReadyArchive, event: DataExportReadyPayload): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.dataExport.updateMany({
        where: { id, status: 'collecting' },
        data: {
          status: 'ready',
          archiveAssetId: archive.archiveAssetId,
          sizeBytes: archive.sizeBytes,
          fileAssetIds: archive.fileAssetIds,
          finishedAt: archive.finishedAt,
          expiresAt: archive.expiresAt,
        },
      });
      if (updated.count === 0) return false;

      const envelope: BaseEvent<DataExportReadyPayload> = {
        eventId: randomUUID(),
        eventType: OPS_EVENT_TYPES.DATA_EXPORT_READY,
        eventVersion: '1.0',
        occurredAt: archive.finishedAt.toISOString(),
        source: 'operations-service',
        payload: event,
      };
      await tx.outbox.create({
        data: {
          id: randomUUID(),
          eventId: envelope.eventId,
          eventType: envelope.eventType,
          exchange: EXCHANGES.OPERATIONS!,
          routingKey: envelope.eventType,
          payload: JSON.stringify(envelope),
          occurredAt: archive.finishedAt,
        },
      });
      return true;
    });
  }

  async markFailed(id: string, failure: DataExportFailure, finishedAt: Date): Promise<boolean> {
    const updated = await this.prisma.dataExport.updateMany({
      where: { id, status: 'collecting' },
      data: { status: 'failed', failure: failure as unknown as Prisma.InputJsonValue, finishedAt },
    });
    return updated.count > 0;
  }

  async deleteByUser(userId: string): Promise<number> {
    return (await this.prisma.dataExport.deleteMany({ where: { userId } })).count;
  }

  async expireReady(now: Date): Promise<number> {
    return (
      await this.prisma.dataExport.updateMany({
        where: { status: 'ready', expiresAt: { lte: now } },
        data: { status: 'expired' },
      })
    ).count;
  }

  async failStale(startedBefore: Date, now: Date): Promise<number> {
    const failure: DataExportFailure = { reason: 'interrupted' };
    return (
      await this.prisma.dataExport.updateMany({
        where: { status: 'collecting', startedAt: { lt: startedBefore } },
        data: { status: 'failed', failure: failure as unknown as Prisma.InputJsonValue, finishedAt: now },
      })
    ).count;
  }

  async deleteRequestedBefore(requestedBefore: Date): Promise<number> {
    return (await this.prisma.dataExport.deleteMany({ where: { requestedAt: { lt: requestedBefore } } })).count;
  }

  async listByUser(userId: string, limit: number): Promise<DataExport[]> {
    const rows = await this.prisma.dataExport.findMany({
      where: { userId },
      orderBy: { requestedAt: 'desc' },
      take: limit,
    });
    return rows.map(toDomain);
  }

  async requestBySupport(userId: string, audit: (exportId: string) => AdminAuditEntry): Promise<DataExport> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.dataExport.create({ data: { userId, trigger: 'admin', status: 'pending' } });
      await recordAdminAction(tx, audit(created.id));
      return toDomain(created);
    });
  }
}
