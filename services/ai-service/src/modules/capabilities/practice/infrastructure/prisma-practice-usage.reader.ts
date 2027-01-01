import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { microCredits } from '../../../ledger/domain/credits.js';
import { LEARNER_CAPPED_SURFACES, PRECHECK_SURFACE } from '../application/precheck/precheck-limits.js';
import type { Payer } from '../../../access/domain/payer.js';
import type { IPracticeUsageReader, PracticeUsage } from '../application/ports/practice-usage.reader.js';

/** Served by the (payer_id, actor_user_id, surface, created_at) index. */
@Injectable()
export class PrismaPracticeUsageReader implements IPracticeUsageReader {
  constructor(private readonly prisma: PrismaService) {}

  async usage(query: { payer: Payer; userId: string; exerciseId: string; from: Date; to: Date }): Promise<PracticeUsage> {
    const learner = {
      payerType: query.payer.type,
      payerId: query.payer.id,
      actorUserId: query.userId,
      surface: PRECHECK_SURFACE,
    };
    const window = { ...learner, createdAt: { gte: query.from, lt: query.to } };
    const [exercise, learnerMicro, spent, checks] = await Promise.all([
      this.prisma.aiCall.groupBy({ by: ['checkId'], where: { ...learner, exerciseId: query.exerciseId, outcome: 'ok', checkId: { not: null } } }),
      this.spentMicro(query),
      this.prisma.aiCall.aggregate({ where: window, _sum: { credits: true } }),
      this.prisma.aiCall.groupBy({ by: ['checkId'], where: { ...window, outcome: 'ok', checkId: { not: null } } }),
    ]);
    return {
      exerciseChecks: exercise.length,
      learnerMicro,
      checksMicro: microOf(spent._sum.credits),
      learnerChecks: checks.length,
    };
  }

  async spentMicro(query: { payer: Payer; userId: string; from: Date; to: Date }): Promise<bigint> {
    const spent = await this.prisma.aiCall.aggregate({
      where: {
        payerType: query.payer.type,
        payerId: query.payer.id,
        actorUserId: query.userId,
        surface: { in: [...LEARNER_CAPPED_SURFACES] },
        createdAt: { gte: query.from, lt: query.to },
      },
      _sum: { credits: true },
    });
    return microOf(spent._sum.credits);
  }
}

/** toFixed: a Decimal prints tiny sums in exponent form otherwise. */
function microOf(credits: { toFixed(places: number): string } | null): bigint {
  return credits ? microCredits(credits.toFixed(6)) : 0n;
}
