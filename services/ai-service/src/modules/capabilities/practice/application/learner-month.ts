import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Payer } from '../../../access/domain/payer.js';
import { PRACTICE_USAGE_READER, type IPracticeUsageReader } from './ports/practice-usage.reader.js';
import { calendarMonthOf, monthSpent } from './precheck/precheck-limits.js';

/**
 * The learner's monthly credits under one payer (plan 84 §2, Q2), for a dictionary word's take
 * (plan 106, К3) — the same limit a rehearsal counts against, over the same surfaces.
 */
@Injectable()
export class LearnerMonth {
  private readonly logger = new Logger(LearnerMonth.name);

  constructor(@Inject(PRACTICE_USAGE_READER) private readonly usage: IPracticeUsageReader) {}

  /**
   * When the month is spent, the moment the next one begins; null while there is something left.
   * A ledger that cannot be read lets the take through uncounted, as a rehearsal's does: the
   * payer's pool still holds.
   */
  async spent(payer: Payer, userId: string, perLearnerMonthlyCredits: number | null): Promise<{ periodEnd: string } | null> {
    if (perLearnerMonthlyCredits === null) return null;
    const month = calendarMonthOf(new Date());
    try {
      const micro = await this.usage.spentMicro({ payer, userId, ...month });
      return monthSpent(perLearnerMonthlyCredits, micro) ? { periodEnd: month.to.toISOString() } : null;
    } catch (err) {
      this.logger.warn(
        `Month of ${userId} under ${payer.type} ${payer.id} unreadable; not counted: ` +
          (err instanceof Error ? err.message : String(err)),
      );
      return null;
    }
  }
}
