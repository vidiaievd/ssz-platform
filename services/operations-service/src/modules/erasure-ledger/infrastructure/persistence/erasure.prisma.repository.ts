import { Injectable } from '@nestjs/common';
import { OPS_EVENT_TYPES, USER_DATA_SERVICES } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { ErasureReport } from '../../domain/erasure.js';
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
}
