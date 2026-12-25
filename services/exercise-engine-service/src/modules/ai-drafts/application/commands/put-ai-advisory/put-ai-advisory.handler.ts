import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { readSubmission } from '@ssz/shared-kernel/read-aloud';
import { Result } from '../../../../../shared/kernel/result.js';
import { ReviewScoring } from '../../../../attempts/application/services/review-scoring.js';
import {
  suggestedRatingOf,
  type AiAdvisory,
  type AiAdvisorySettlement,
} from '../../../../attempts/domain/ai-advisory.js';
import type { Attempt } from '../../../../attempts/domain/entities/attempt.entity.js';
import {
  ATTEMPT_REPOSITORY,
  type IAttemptRepository,
} from '../../../../attempts/domain/repositories/attempt.repository.js';
import { decisionsUnderMachine, marksOf, type AiVerdict } from '../../../domain/ai-verdict.js';
import type { AiDraftMark } from '../../../domain/entities/attempt-ai-draft.entity.js';
import { marksOnTasks, ruleOnSpeech } from '../../../domain/speech-verdict.js';
import { advisoryReads } from '../../queries/get-review-subject/review-subject.js';
import { PutAiAdvisoryCommand, type AdvisoryWrite, type AdvisoryWriteMeta } from './put-ai-advisory.command.js';

export type PutAiAdvisoryError =
  | { code: 'ATTEMPT_NOT_FOUND' }
  /** No advisory review was asked for this attempt at hand-in. */
  | { code: 'NO_ADVISORY_REQUESTED' }
  /** The record is settled already — what the learner read stays as it is. */
  | { code: 'ADVISORY_EXISTS' }
  /** The review is not of this template's kind: a live answer needs `speech`, a text work has none. */
  | { code: 'TEMPLATE_NOT_SUPPORTED' }
  /** Items the machine left open, prompts or rubric criteria the verdict says nothing about. */
  | { code: 'VERDICT_INCOMPLETE'; missing: string[] }
  /** The exercise was deleted: the machine's part of the score cannot be recomputed. */
  | { code: 'EXERCISE_GONE' }
  /** content-service could not be read to recompute what the machine closed — retry. */
  | { code: 'CONTENT_UNAVAILABLE' };

/**
 * ai-service's advisory review of work nobody reviews (plan 91, 1.8-91): the model's remarks,
 * its verdict turned into a suggested rating — or why there is none. Written once onto the
 * attempt's advisory record (`attempts.ai_advisory`).
 *
 * Nothing else moves: the attempt stays `NO_REVIEWER`, unscored; nothing is published — the
 * learner's own rating (`rateSelf`) is what reaches memory, carrying the suggestion beside it.
 * The verdict is scored as a model's verdict is (`PutAiReviewHandler.rule`): the machine
 * decides every item it closed, the model the rest; an essay by its marks against the rubric
 * frozen at hand-in. The score only places the suggestion (`suggestedRatingOf`).
 *
 * A text work's speech tasks are marked beside the verdict (plan 104, К4) and move neither the
 * score nor the suggestion.
 *
 * A live answer (plan 104) is ruled by `ruleOnSpeech`: prompt by prompt, on the criteria a
 * transcript shows, with its speech tasks marked beside.
 *
 * Once only, and the write is the column alone under "still pending" (`settleAdvisory`): a
 * redelivery after a lost answer is refused with `ADVISORY_EXISTS`, and the learner's rating
 * landing beside it is never overwritten.
 */
@CommandHandler(PutAiAdvisoryCommand)
export class PutAiAdvisoryHandler implements ICommandHandler<PutAiAdvisoryCommand> {
  constructor(
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    private readonly scoring: ReviewScoring,
  ) {}

  async execute(command: PutAiAdvisoryCommand): Promise<Result<AiAdvisory, PutAiAdvisoryError>> {
    const attempt = await this.attempts.findById(command.attemptId);
    if (!attempt) return Result.fail({ code: 'ATTEMPT_NOT_FOUND' });
    if (attempt.aiAdvisory === null) return Result.fail({ code: 'NO_ADVISORY_REQUESTED' });
    if (attempt.aiAdvisory.status !== 'pending') return Result.fail({ code: 'ADVISORY_EXISTS' });

    const settlement = await this.settlementOf(attempt, command);
    if (settlement.isFail) return Result.fail(settlement.error);

    const settled = attempt.settleAdvisory(settlement.value);
    if (settled.isFail) return Result.fail({ code: settled.error });
    if (!(await this.attempts.settleAdvisory(attempt))) return Result.fail({ code: 'ADVISORY_EXISTS' });
    return Result.ok(settled.value);
  }

  private async settlementOf(
    attempt: Attempt,
    command: PutAiAdvisoryCommand,
  ): Promise<Result<AiAdvisorySettlement, PutAiAdvisoryError>> {
    const { write, meta } = command;
    if (write.status === 'failed') return Result.ok(empty('failed', write.errorCode, meta));
    if (write.status === 'refused') {
      return Result.ok({ ...empty('refused', write.reason, meta), availableAt: write.availableAt ?? null });
    }

    if (write.speech) return this.speechSettlement(attempt, write, write.speech, meta);
    if (!advisoryReads('review_advisory', attempt.templateCode)) return Result.fail({ code: 'TEMPLATE_NOT_SUPPORTED' });
    if (write.verdict === null) return Result.fail({ code: 'VERDICT_INCOMPLETE', missing: ['verdict'] });
    const ruled = await this.rule(attempt, write.verdict, write.marks);
    if (ruled.isFail) return Result.fail(ruled.error);

    const { outcome, score } = ruled.value;
    return Result.ok({
      ...empty('ready', null, meta),
      outcome,
      score,
      suggestedRating: suggestedRatingOf(outcome, score),
      summary: summaryOf(write),
      items: write.items,
      marks: write.marks,
      // The whole answer was in front of the model: nothing here goes unread as speech can.
      speechMarks: marksOnTasks(attempt.speechTasks, write.speechMarks ?? []),
    });
  }

  /** Reads nothing from content-service: the rubric and the tasks are the attempt's own snapshots. */
  private speechSettlement(
    attempt: Attempt,
    write: Extract<AdvisoryWrite, { status: 'ready' }>,
    speech: NonNullable<Extract<AdvisoryWrite, { status: 'ready' }>['speech']>,
    meta: AdvisoryWriteMeta,
  ): Result<AiAdvisorySettlement, PutAiAdvisoryError> {
    if (!advisoryReads('speech_review', attempt.templateCode)) return Result.fail({ code: 'TEMPLATE_NOT_SUPPORTED' });

    // A prompt carried from a returned try keeps the ruling it was passed with.
    const recorded = (readSubmission(attempt.submittedAnswer)?.recordings ?? [])
      .filter((r) => !r.carried)
      .map((r) => r.itemId);
    const ruled = ruleOnSpeech(recorded, attempt.rubricSnapshot, attempt.speechTasks, {
      outcome: write.verdict?.outcome ?? null,
      prompts: speech.prompts,
      items: write.items,
      speechMarks: speech.speechMarks,
    });
    if (ruled.isFail) return Result.fail({ code: 'VERDICT_INCOMPLETE', missing: ruled.error });
    return Result.ok({ ...empty('ready', null, meta), ...ruled.value, summary: summaryOf(write) });
  }

  /** The verdict's outcome and score, as `PutAiReviewHandler.rule` computes them for a verdict that counts. */
  private async rule(
    attempt: Attempt,
    verdict: AiVerdict,
    marks: AiDraftMark[] | null,
  ): Promise<Result<{ outcome: 'approved' | 'returned'; score: number }, PutAiAdvisoryError>> {
    const snapshot = attempt.rubricSnapshot;
    if (snapshot) {
      const scored = this.scoring.scoreOf([], [], { snapshot, marks: marksOf(marks) });
      const outcome = scored.rubric;
      if (outcome === null || !outcome.complete) {
        return Result.fail({ code: 'VERDICT_INCOMPLETE', missing: outcome?.missing ?? [] });
      }
      return Result.ok({ outcome: outcome.passed ? 'approved' : 'returned', score: scored.score });
    }

    const auto = await this.scoring.autoOutcomes(attempt);
    if (auto.isFail) {
      return Result.fail({ code: auto.error.statusCode === 404 ? 'EXERCISE_GONE' : 'CONTENT_UNAVAILABLE' });
    }
    const { decisions, missing } = decisionsUnderMachine(auto.value, verdict.decisions);
    if (missing.length > 0) return Result.fail({ code: 'VERDICT_INCOMPLETE', missing });
    return Result.ok({ outcome: verdict.outcome, score: this.scoring.scoreOf(auto.value, decisions).score });
  }
}

function summaryOf(write: { summary: string | null }): string | null {
  return (write.summary ?? '').trim() === '' ? null : write.summary;
}

function empty(
  status: AiAdvisorySettlement['status'],
  errorCode: string | null,
  meta: AdvisoryWriteMeta,
): AiAdvisorySettlement {
  return {
    status,
    outcome: null,
    score: null,
    suggestedRating: null,
    summary: null,
    items: [],
    marks: null,
    speech: null,
    speechMarks: [],
    availableAt: null,
    errorCode,
    ...meta,
  };
}
