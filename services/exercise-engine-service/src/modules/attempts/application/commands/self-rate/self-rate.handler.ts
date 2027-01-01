import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Inject, Logger } from '@nestjs/common';
import {
  readSubmission as raReadSubmission,
  TEMPLATE_CODE as READ_ALOUD,
} from '@ssz/shared-kernel/read-aloud';
import { SelfRateCommand } from './self-rate.command.js';
import type { Attempt, SelfRating } from '../../../domain/entities/attempt.entity.js';
import {
  ATTEMPT_REPOSITORY,
  type IAttemptRepository,
} from '../../../domain/repositories/attempt.repository.js';
import {
  EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../../../../shared/application/ports/event-publisher.port.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { atomsFlagged, publishAtomsFlagged } from '../../services/flagged-atoms.js';
import { publishAttemptEvents } from '../../services/review-verdict.js';

export type SelfRateError =
  | { code: 'ATTEMPT_NOT_FOUND' }
  | { code: 'FORBIDDEN' }
  /** Only work nobody reviews is rated by the learner — a teacher or a model rules on the rest. */
  | { code: 'NOT_SELF_RATABLE'; status: string }
  /** Rated once already; the answer carries the rating that stands. */
  | { code: 'ALREADY_RATED'; rating: SelfRating; ratedAt: Date };

export interface SelfRateResult {
  attemptId: string;
  rating: SelfRating;
  ratedAt: string;
}

/**
 * The learner's own rating of free-form work nobody reviews (plan 91, step 1a.3c).
 *
 * The screen has shown the author's answer beside the learner's (`key`, step 1a.3a); this
 * takes the one word the learner says about it and hands it to memory. The rating is the
 * learner's and the server cannot check it — what it guards is that it is given once, on
 * the learner's own closed work, and that it lands on the cards a verdict would have rated.
 *
 * Rating the work also confirms the advisory review read before it (plan 104, Р11): the rules its
 * remarks name go to memory as a nudge — sooner, never a grade — whichever of the three ratings
 * was chosen. A remark the learner withdrew names nothing.
 */
@CommandHandler(SelfRateCommand)
export class SelfRateHandler implements ICommandHandler<SelfRateCommand> {
  private readonly logger = new Logger(SelfRateHandler.name);

  constructor(
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    @Inject(EVENT_PUBLISHER) private readonly publisher: IEventPublisher,
  ) {}

  async execute(command: SelfRateCommand): Promise<Result<SelfRateResult, SelfRateError>> {
    const attempt = await this.attempts.findById(command.attemptId);
    if (!attempt) return Result.fail({ code: 'ATTEMPT_NOT_FOUND' });
    if (attempt.userId !== command.userId) return Result.fail({ code: 'FORBIDDEN' });

    // Said before the status: a learner who rated and reloads must hear «already rated»
    // with their rating, not a refusal that reads like an error.
    if (attempt.selfRating !== null) {
      return Result.fail({
        code: 'ALREADY_RATED',
        rating: attempt.selfRating,
        ratedAt: attempt.selfRatedAt ?? new Date(),
      });
    }
    if (attempt.status !== 'NO_REVIEWER') {
      return Result.fail({ code: 'NOT_SELF_RATABLE', status: attempt.status });
    }

    const rated = attempt.rateSelf(command.rating, { gapKeys: promptKeys(attempt) });
    if (rated.isFail) {
      return Result.fail({ code: 'NOT_SELF_RATABLE', status: attempt.status });
    }

    // A review that lands after this read was not in front of the learner: it confirms nothing.
    const reviewRead = attempt.aiAdvisory?.status === 'ready';

    await this.attempts.save(attempt);
    await publishAttemptEvents(this.publisher, attempt);
    if (reviewRead) await this.sendRules(attempt);

    return Result.ok({
      attemptId: attempt.id,
      rating: command.rating,
      ratedAt: (attempt.selfRatedAt ?? new Date()).toISOString(),
    });
  }

  /**
   * Read again after the save: a remark withdrawn while the rating was on its way is in the row,
   * and none can be withdrawn once the rating is stored. The rating stands whatever happens here.
   */
  private async sendRules(attempt: Attempt): Promise<void> {
    try {
      const remarks = (await this.attempts.findById(attempt.id))?.aiAdvisory?.items ?? [];
      const named = remarks.filter((r) => !r.disputedAt).map((r) => r.atomRef);
      await publishAtomsFlagged(this.publisher, this.logger, atomsFlagged(attempt, 'ai_advisory', named, new Date()));
    } catch (err) {
      this.logger.warn(
        `Rules of the advisory review on attempt ${attempt.id} not sent: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

/**
 * A `read_aloud` holds a card per prompt, not one for the exercise — a teacher's verdict rates
 * each prompt (plan 70, RA-Q6) — so the learner's rating goes to the prompts they recorded.
 * A prompt carried from an earlier try was rated when it passed. Every other template rates
 * the exercise as one.
 */
function promptKeys(attempt: Attempt): string[] | undefined {
  if (attempt.templateCode !== READ_ALOUD) return undefined;
  const recordings = raReadSubmission(attempt.submittedAnswer)?.recordings ?? [];
  const keys = recordings.filter((recording) => !recording.carried).map((r) => r.itemId);
  return keys.length > 0 ? keys : undefined;
}
