import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AiGateway } from '../../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../../ledger/domain/ai-call.js';
import { AtomCatalogResolver } from '../../../grammar-atoms/application/atom-catalog.resolver.js';
import { EMPTY_CATALOG, GRAMMAR_ASPECTS } from '../../../grammar-atoms/domain/atom-catalog.js';
import { unaskable } from '../../../review-draft/application/review-input.js';
import { toDirectSubject } from '../../../review-direct/application/direct-subject.js';
import { LearnerPayerResolver } from '../../../review-direct/application/learner-payer.resolver.js';
import {
  LEARNER_LANGUAGE_READER,
  type ILearnerLanguageReader,
} from '../../../review-direct/application/ports/learner-language.reader.js';
import { toDirectReview } from '../../../review-direct/domain/direct-review.js';
import { directReviewRequest } from '../../../review-direct/prompts/prompts.js';
import { tasksOn, toSpeechTaskMarks, type RawTaskMarks } from '../../../speech-tasks/domain/speech-tasks.js';
import { REVIEW_ADVISORY } from '../../review-advisory.capability.js';
import { AdvisoryWriter, type AdvisoryReviewOutcome } from '../advisory-writer.js';
import { SELF_STUDY_ADVISORY_SURFACE, settlementOf, UNASKABLE_SKIPS } from '../call-settlement.js';
import { ADVISORY_ATTEMPTS_CLIENT, type IAdvisoryAttemptsClient } from '../ports/advisory-attempts.client.js';
import { AdvisoryReviewCommand } from './advisory-review.command.js';

/**
 * An advisory review (plan 91, 1.8-91, step 3): the submission beside its key, from
 * exercise-engine → the gateway under the learner's tariff (`ai.review_advisory`, surface
 * `self_study_advisory`) with `review_direct`'s prompts for a learner alone → the review and
 * its verdict onto the attempt's advisory record, where the engine turns the verdict into a
 * suggested rating. Beside it, what the learner's confirmation sends on (plan 104, К4): the rule
 * of the course a grammar remark is about, and a mark on each speech task of the work.
 *
 * The attempt is closed already (`NO_REVIEWER`): nothing here closes, returns or scores it, and
 * the learner may rate the work alone at any moment. So every way out is free — the gate's
 * refusal, nothing to ask, a failed call — and is written as such only so the learner's screen
 * stops showing "AI is reading". Idempotent through the engine's record: a second delivery finds
 * it settled (`ADVISORY_EXISTS`) and asks no model.
 */
@CommandHandler(AdvisoryReviewCommand)
export class AdvisoryReviewHandler implements ICommandHandler<AdvisoryReviewCommand, AdvisoryReviewOutcome> {
  private readonly logger = new Logger(AdvisoryReviewHandler.name);

  constructor(
    private readonly gateway: AiGateway,
    private readonly payers: LearnerPayerResolver,
    @Inject(ADVISORY_ATTEMPTS_CLIENT) private readonly attempts: IAdvisoryAttemptsClient,
    @Inject(LEARNER_LANGUAGE_READER) private readonly learners: ILearnerLanguageReader,
    private readonly writer: AdvisoryWriter,
    private readonly atomCatalogs: AtomCatalogResolver,
  ) {}

  async execute(command: AdvisoryReviewCommand): Promise<AdvisoryReviewOutcome> {
    const found = await this.attempts.getSubject(command.attemptId);
    if (!found) return { kind: 'skipped', reason: 'attempt_not_found' };
    // Advisory is for a learner without a school; a school's work has its own reviewers.
    if (found.schoolId !== null) return { kind: 'skipped', reason: 'school_work' };
    if (found.skip) {
      const cause = found.skip.toLowerCase();
      if (UNASKABLE_SKIPS.has(found.skip)) return this.writer.settle(command.attemptId, { status: 'failed', errorCode: cause }, null);
      return { kind: 'skipped', reason: cause };
    }
    if (!found.subject) return { kind: 'skipped', reason: 'no_subject' };

    const unasked = unaskable(found.subject);
    if (unasked) return this.writer.settle(command.attemptId, { status: 'failed', errorCode: unasked }, null);

    const language = await this.learnerLanguage(found.userId);
    const subject = toDirectSubject(found.subject, language);
    const catalog = subject.input.aspects.some((aspect) => GRAMMAR_ASPECTS.has(aspect))
      ? await this.atomCatalogs.forLearner({ userId: found.userId, courseId: found.courseId ?? null, language: language ?? 'en' })
      : EMPTY_CATALOG;
    const tasks = tasksOn(found.speechTasks ?? [], subject.input.sentences);
    const context: CallContext = {
      payer: await this.payers.resolve({ userId: found.userId }),
      actor: { userId: found.userId, role: null },
      surface: SELF_STUDY_ADVISORY_SURFACE,
    };
    const call = await this.gateway.call(REVIEW_ADVISORY.code, context, (promptVersion) =>
      directReviewRequest(promptVersion, subject, 'self_study', { catalog, tasks }),
    );
    const { advisory, meta } = settlementOf(REVIEW_ADVISORY.code, context, call, (data) => ({
      status: 'ready',
      ...toDirectReview(data, subject.input, catalog),
      ...(tasks.length > 0 ? { speechMarks: toSpeechTaskMarks(tasks, (data as { tasks?: RawTaskMarks }).tasks) } : {}),
    }));
    return this.writer.settle(command.attemptId, advisory, meta);
  }

  /** The language is a nicety, not a precondition: unreadable → the exercise's own label. */
  private async learnerLanguage(userId: string): Promise<string | null> {
    try {
      return await this.learners.explanationLanguage(userId);
    } catch (err) {
      this.logger.warn(`Explanation language of ${userId} unreadable: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }
}
