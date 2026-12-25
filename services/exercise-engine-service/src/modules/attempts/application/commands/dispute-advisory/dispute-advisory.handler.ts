import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Result } from '../../../../../shared/kernel/result.js';
import { advisoryView, type AdvisoryRow, type AdvisoryView } from '../../../domain/ai-advisory.js';
import type { Attempt, SelfRating } from '../../../domain/entities/attempt.entity.js';
import { ATTEMPT_REPOSITORY, type IAttemptRepository } from '../../../domain/repositories/attempt.repository.js';
import { DisputeAdvisoryCommand } from './dispute-advisory.command.js';

export type DisputeAdvisoryError =
  | { code: 'ATTEMPT_NOT_FOUND' }
  | { code: 'FORBIDDEN' }
  /** No review to disagree with: none was asked for, it is still coming, or none came. */
  | { code: 'NO_ADVISORY_REVIEW' }
  /** The review has no such row. */
  | { code: 'ROW_NOT_FOUND' }
  /** A remark of rated work: its rule went to the cards with the rating. */
  | { code: 'ALREADY_RATED'; rating: SelfRating; ratedAt: Date };

/**
 * «I said something else» on a remark, «I disagree» on a speech task's mark (plan 104, К4).
 *
 * Neither changes the review: the points, the suggested rating and the mark stay as the model gave
 * them. A withdrawn remark keeps its rule from the cards, so it is taken only until the rating
 * sends the rules (`SelfRateHandler`); a disputed mark is counted and may come at any time.
 */
@CommandHandler(DisputeAdvisoryCommand)
export class DisputeAdvisoryHandler implements ICommandHandler<DisputeAdvisoryCommand> {
  constructor(@Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository) {}

  async execute(command: DisputeAdvisoryCommand): Promise<Result<AdvisoryView, DisputeAdvisoryError>> {
    const { attemptId, userId, row, index, disputed } = command;
    const attempt = await this.attempts.findById(attemptId);
    if (!attempt) return Result.fail({ code: 'ATTEMPT_NOT_FOUND' });
    if (attempt.userId !== userId) return Result.fail({ code: 'FORBIDDEN' });

    const refusal = refusalOf(attempt, row, index);
    if (refusal) return Result.fail(refusal);
    // Said already: the first moment stands.
    if (Boolean(rowsOf(attempt, row)[index].disputedAt) === disputed) return Result.ok(viewOf(attempt));

    const written = await this.attempts.disputeAdvisoryRow(attemptId, row, index, disputed ? new Date() : null);
    const after = await this.attempts.findById(attemptId);
    if (!after) return Result.fail({ code: 'ATTEMPT_NOT_FOUND' });
    // The rating landed between the read and the write.
    if (!written) return Result.fail(refusalOf(after, row, index) ?? { code: 'NO_ADVISORY_REVIEW' });
    return Result.ok(viewOf(after));
  }
}

function refusalOf(attempt: Attempt, row: AdvisoryRow, index: number): DisputeAdvisoryError | null {
  if (attempt.aiAdvisory?.status !== 'ready') return { code: 'NO_ADVISORY_REVIEW' };
  if (index >= rowsOf(attempt, row).length) return { code: 'ROW_NOT_FOUND' };
  if (row === 'remark' && attempt.selfRating !== null) {
    return { code: 'ALREADY_RATED', rating: attempt.selfRating, ratedAt: attempt.selfRatedAt ?? new Date() };
  }
  return null;
}

function rowsOf(attempt: Attempt, row: AdvisoryRow): ReadonlyArray<{ disputedAt?: string | null }> {
  return (row === 'remark' ? attempt.aiAdvisory?.items : attempt.aiAdvisory?.speechMarks) ?? [];
}

/** Checked before: the record is there and `ready`. */
function viewOf(attempt: Attempt): AdvisoryView {
  return advisoryView(attempt.aiAdvisory)!;
}
