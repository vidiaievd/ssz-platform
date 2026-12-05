import { Inject, Logger, Optional } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AiGateway, type GatewayCall } from '../../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../../ledger/domain/ai-call.js';
import { describeCall, type CallReport } from '../../../application/describe-call.js';
import type { DraftWriteMeta } from '../../../review-draft/application/ports/review-attempts.client.js';
import { unaskable } from '../../../review-draft/application/review-input.js';
import { toDirectSubject } from '../../../review-direct/application/direct-subject.js';
import { LearnerPayerResolver } from '../../../review-direct/application/learner-payer.resolver.js';
import {
  LEARNER_LANGUAGE_READER,
  type ILearnerLanguageReader,
} from '../../../review-direct/application/ports/learner-language.reader.js';
import { toDirectReview } from '../../../review-direct/domain/direct-review.js';
import { directReviewRequest } from '../../../review-direct/prompts/prompts.js';
import { REVIEW_ADVISORY } from '../../review-advisory.capability.js';
import {
  ADVISORY_ATTEMPTS_CLIENT,
  type AdvisoryToWrite,
  type IAdvisoryAttemptsClient,
} from '../ports/advisory-attempts.client.js';
import { AdvisoryReviewCommand } from './advisory-review.command.js';

/** The ledger's surface for advisory reviews of a learner studying alone. */
export const SELF_STUDY_ADVISORY_SURFACE = 'self_study_advisory';

/** Engine skips that mean the work can never be asked about: settled as `failed`, so nobody waits. */
const UNASKABLE_SKIPS = new Set(['TEMPLATE_NOT_SUPPORTED', 'EXERCISE_GONE']);

/** Gateway outcomes where no model was asked because the payer may not ask one. */
const REFUSED_OUTCOMES = new Set<CallReport['outcome']>(['disabled', 'refused_policy', 'refused_quota']);

export type AdvisoryReviewOutcome =
  /** Nothing to do: settled already, a school's work, or no advisory asked. The reason, for the log. */
  | { kind: 'skipped'; reason: string }
  /** The record is settled: `ready` with remarks, or `failed` / `refused` with the cause. */
  | { kind: 'settled'; status: AdvisoryToWrite['status']; cause: string | null; remarks: number; aiCallId: string | null }
  /** The engine refused the write (settled meanwhile, a verdict it cannot read). */
  | { kind: 'refused_by_engine'; code: string; aiCallId: string | null }
  /** The engine could not be reached after the retry; the record stays waiting. */
  | { kind: 'write_lost'; aiCallId: string | null };

const WRITE_ATTEMPTS = 2;
/** Pause before the second write; a token so tests need not wait. */
export const ADVISORY_WRITE_RETRY_MS = Symbol('ADVISORY_WRITE_RETRY_MS');

/**
 * An advisory review (plan 91, 1.8-91, step 3): the submission beside its key, from
 * exercise-engine → the gateway under the learner's tariff (`ai.review_advisory`, surface
 * `self_study_advisory`) with `review_direct`'s prompts for a learner alone → the review and
 * its verdict onto the attempt's advisory record, where the engine turns the verdict into a
 * suggested rating.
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
    @Optional() @Inject(ADVISORY_WRITE_RETRY_MS) private readonly writeRetryMs: number = 1_000,
  ) {}

  async execute(command: AdvisoryReviewCommand): Promise<AdvisoryReviewOutcome> {
    const found = await this.attempts.getSubject(command.attemptId);
    if (!found) return { kind: 'skipped', reason: 'attempt_not_found' };
    // Advisory is for a learner without a school; a school's work has its own reviewers.
    if (found.schoolId !== null) return { kind: 'skipped', reason: 'school_work' };
    if (found.skip) {
      const cause = found.skip.toLowerCase();
      if (UNASKABLE_SKIPS.has(found.skip)) return this.settle(command.attemptId, { status: 'failed', errorCode: cause }, null);
      return { kind: 'skipped', reason: cause };
    }
    if (!found.subject) return { kind: 'skipped', reason: 'no_subject' };

    const unasked = unaskable(found.subject);
    if (unasked) return this.settle(command.attemptId, { status: 'failed', errorCode: unasked }, null);

    const subject = toDirectSubject(found.subject, await this.learnerLanguage(found.userId));
    const context: CallContext = {
      payer: await this.payers.resolve({ userId: found.userId }),
      actor: { userId: found.userId, role: null },
      surface: SELF_STUDY_ADVISORY_SURFACE,
    };
    const call = await this.gateway.call(REVIEW_ADVISORY.code, context, (promptVersion) =>
      directReviewRequest(promptVersion, subject, 'self_study'),
    );
    const report = describeCall(REVIEW_ADVISORY.code, context, call);

    // No model reached: switched off, refused by the gate, every model skipped, the tariff unreadable.
    if (report.answeredBy === null) {
      const cause = report.errorCode ?? report.outcome;
      const advisory: AdvisoryToWrite = REFUSED_OUTCOMES.has(report.outcome)
        ? { status: 'refused', reason: cause }
        : { status: 'failed', errorCode: cause };
      return this.settle(command.attemptId, advisory, { aiCallId: report.callId, providerId: null, modelId: null, promptVersion: report.promptVersion });
    }

    const advisory: AdvisoryToWrite =
      report.outcome === 'ok' && report.output?.kind === 'structured'
        ? { status: 'ready', ...toDirectReview(report.output.data, subject.input) }
        : { status: 'failed', errorCode: report.errorCode ?? 'invalid_response' };
    const meta: DraftWriteMeta = {
      aiCallId: report.callId,
      providerId: calledProviderId(call),
      modelId: report.answeredBy.modelId,
      promptVersion: report.promptVersion,
    };
    const outcome = await this.settle(command.attemptId, advisory, meta);
    // A ready review the engine cannot read is as good as no answer: settle it as failed, so
    // the screen stops waiting. A record settled meanwhile refuses this too, harmlessly.
    if (outcome.kind === 'refused_by_engine' && advisory.status === 'ready' && outcome.code !== 'ADVISORY_EXISTS') {
      const failed = await this.settle(command.attemptId, { status: 'failed', errorCode: `engine_${outcome.code.toLowerCase()}` }, meta);
      return failed.kind === 'settled' ? failed : outcome;
    }
    return outcome;
  }

  /** Writes the record, retrying once: after a paid call a redelivery would ask the model again. */
  private async settle(
    attemptId: string,
    advisory: AdvisoryToWrite,
    meta: DraftWriteMeta | null,
  ): Promise<AdvisoryReviewOutcome> {
    const aiCallId = meta?.aiCallId ?? null;
    for (let attempt = 1; ; attempt++) {
      try {
        const written = await this.attempts.putAdvisory(attemptId, advisory, meta);
        if (!written.written) return { kind: 'refused_by_engine', code: written.code, aiCallId };
        return {
          kind: 'settled',
          status: advisory.status,
          cause: advisory.status === 'failed' ? advisory.errorCode : advisory.status === 'refused' ? advisory.reason : null,
          remarks: advisory.status === 'ready' ? advisory.items.length : 0,
          aiCallId,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const label = `Advisory review of ${attemptId}${aiCallId ? ` (call ${aiCallId})` : ''}`;
        if (attempt >= WRITE_ATTEMPTS) {
          this.logger.error(`${label} lost: ${message}`);
          return { kind: 'write_lost', aiCallId };
        }
        this.logger.warn(`${label} not written, retrying: ${message}`);
        await new Promise((resolve) => setTimeout(resolve, this.writeRetryMs));
      }
    }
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

function calledProviderId({ routed }: GatewayCall): string | null {
  if (routed.isOk) return routed.value.model.model.providerId;
  return routed.error.kind === 'error' ? routed.error.model.model.providerId : null;
}
