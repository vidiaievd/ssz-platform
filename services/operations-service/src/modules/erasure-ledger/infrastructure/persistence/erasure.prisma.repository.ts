import { Injectable } from '@nestjs/common';
import { OPS_EVENT_TYPES, USER_DATA_SERVICES, type UserDataService } from '@ssz/contracts';
import type { Prisma } from '../../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { ErasureReport, ErasureStatus, UserErasure } from '../../domain/erasure.js';
import type { IErasureRepository, RecordReportOutcome } from '../../domain/erasure.repository.js';

@Injectable()
export class ErasurePrismaRepository implements IErasureRepository {
  constructor(private readonly prisma: PrismaService) {}

  async open(userId: string, deletedAt: Date): Promise<void> {
    await this.prisma.userErasure.upsert({
      where: { userId },
      create: { userId, deletedAt },
      update: { deletedAt },
    });
  }

  async recordReport(
    eventId: string,
    userId: string,
    report: Omit<ErasureReport, 'receivedAt'>,
    now: Date,
  ): Promise<{ outcome: RecordReportOutcome; completed: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      // Two last reports at once must not both count eleven: one user, one writer at a time.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`erasure:${userId}`}, 0))`;

      const taken = await tx.processedEvent.createMany({
        data: [{ eventId, eventType: OPS_EVENT_TYPES.USER_ERASED }],
        skipDuplicates: true,
      });
      if (taken.count === 0) return { outcome: 'duplicate_event' as const, completed: false };

      const erasure = await tx.userErasure.upsert({
        where: { userId },
        create: { userId, openedAt: now },
        update: {},
      });
      const inserted = await tx.erasureReport.createMany({
        data: [
          {
            userId,
            service: report.service,
            outcome: report.outcome,
            counts: report.counts,
            erasedAt: report.erasedAt,
            receivedAt: now,
          },
        ],
        skipDuplicates: true,
      });
      if (inserted.count === 0) return { outcome: 'repeated' as const, completed: false };
      if (erasure.completedAt) return { outcome: 'recorded' as const, completed: false };

      const reported = await tx.erasureReport.count({
        where: { userId, service: { in: [...USER_DATA_SERVICES] } },
      });
      if (reported < USER_DATA_SERVICES.length) return { outcome: 'recorded' as const, completed: false };
      await tx.userErasure.update({ where: { userId }, data: { completedAt: now } });
      return { outcome: 'recorded' as const, completed: true };
    });
  }

  async list(
    status: ErasureStatus | null,
    overdueBefore: Date,
    page: number,
    limit: number,
  ): Promise<{ items: UserErasure[]; total: number }> {
    const where = whereStatus(status, overdueBefore);
    const [rows, total] = await Promise.all([
      this.prisma.userErasure.findMany({
        where,
        orderBy: [{ completedAt: { sort: 'desc', nulls: 'first' } }, { openedAt: 'asc' }, { userId: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { reports: { select: { service: true, outcome: true, counts: true, erasedAt: true, receivedAt: true } } },
      }),
      this.prisma.userErasure.count({ where }),
    ]);
    return { items: rows.map(toErasure), total };
  }

  async find(userId: string): Promise<UserErasure | null> {
    const row = await this.prisma.userErasure.findUnique({
      where: { userId },
      include: { reports: { select: { service: true, outcome: true, counts: true, erasedAt: true, receivedAt: true } } },
    });
    return row ? toErasure(row) : null;
  }
}

/** The status rule of `erasureStatus` as a filter: overdue = open and older (by deletion, else opening). */
function whereStatus(status: ErasureStatus | null, overdueBefore: Date): Prisma.UserErasureWhereInput {
  const older: Prisma.UserErasureWhereInput = {
    OR: [{ deletedAt: { lt: overdueBefore } }, { deletedAt: null, openedAt: { lt: overdueBefore } }],
  };
  switch (status) {
    case 'complete':
      return { completedAt: { not: null } };
    case 'overdue':
      return { completedAt: null, ...older };
    case 'pending':
      return { completedAt: null, NOT: older };
    default:
      return {};
  }
}

function toErasure(row: {
  userId: string;
  openedAt: Date;
  deletedAt: Date | null;
  completedAt: Date | null;
  reports: Array<{ service: string; outcome: string; counts: unknown; erasedAt: Date; receivedAt: Date }>;
}): UserErasure {
  return {
    userId: row.userId,
    openedAt: row.openedAt,
    deletedAt: row.deletedAt,
    completedAt: row.completedAt,
    reports: row.reports.map((r) => ({
      service: r.service as UserDataService,
      outcome: r.outcome as ErasureReport['outcome'],
      counts: (r.counts as Record<string, number>) ?? {},
      erasedAt: r.erasedAt,
      receivedAt: r.receivedAt,
    })),
  };
}
