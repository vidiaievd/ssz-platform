import { Inject, Logger } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { TEMPLATE_CODE as READ_ALOUD } from '@ssz/shared-kernel/read-aloud';
import type { Attempt } from '../../../../attempts/domain/entities/attempt.entity.js';
import { ATTEMPT_REPOSITORY, type IAttemptRepository } from '../../../../attempts/domain/repositories/attempt.repository.js';
import { learnerReviewCapability } from '../../../../ai-drafts/domain/entities/attempt-ai-draft.entity.js';
import {
  ATTEMPT_AI_DRAFT_REPOSITORY,
  type IAttemptAiDraftRepository,
} from '../../../../ai-drafts/domain/repositories/attempt-ai-draft.repository.js';
import { PASSAGE_WORDS, type IPassageWords } from '../../../../../shared/application/ports/pronunciation-trainer.port.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { trainerWords, weakWordsOf, type TrainerPassage, type TrainerWord } from '../../../domain/trainer-words.js';
import { TrainerAccess, type TrainerAccessError } from '../../trainer-access.js';
import { GetTrainerWordsQuery } from './get-trainer-words.query.js';

export type GetTrainerWordsError = TrainerAccessError | { code: 'PASSAGE_WORDS_UNAVAILABLE' };

export interface TrainerWordsResult {
  attemptId: string;
  language: string;
  words: TrainerWord[];
  /** The review the weak words come from; null when the learner has none on this exercise. */
  weakFrom: { attemptId: string; reviewedAt: Date | null } | null;
}

/** How far back the learner's tries of the exercise are looked through for the last review. */
const RECENT_TRIES = 10;

/**
 * The words of the pronunciation trainer (plan 95, step 4; Q1 = A, Q2 = A): every passage word
 * but the function words, weak ones first. "Weak" is what the last machine review of this
 * exercise by this learner found — a hand-in's reading is the only check the server keeps (a
 * «Сказать» try moves nothing), so the screen adds its own tries of this sitting on top.
 */
@QueryHandler(GetTrainerWordsQuery)
export class GetTrainerWordsHandler implements IQueryHandler<GetTrainerWordsQuery> {
  private readonly logger = new Logger(GetTrainerWordsHandler.name);

  constructor(
    private readonly access: TrainerAccess,
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    @Inject(ATTEMPT_AI_DRAFT_REPOSITORY) private readonly drafts: IAttemptAiDraftRepository,
    @Inject(PASSAGE_WORDS) private readonly passageWords: IPassageWords,
  ) {}

  async execute(query: GetTrainerWordsQuery): Promise<Result<TrainerWordsResult, GetTrainerWordsError>> {
    const subject = await this.access.subject(query.attemptId, query.userId);
    if (subject.isFail) return Result.fail(subject.error);
    const { attempt, prompts } = subject.value;
    const language = attempt.targetLanguage;

    const read = await Promise.all(prompts.map((p) => this.passageWords.of(language, p.text)));
    const passages: TrainerPassage[] = [];
    for (const [i, words] of read.entries()) {
      if (words.isFail) return Result.fail({ code: 'PASSAGE_WORDS_UNAVAILABLE' });
      passages.push({ itemId: prompts[i]!.id, text: prompts[i]!.text, words: words.value });
    }

    const last = await this.lastReview(attempt);
    return Result.ok({
      attemptId: attempt.id,
      language,
      words: trainerWords(passages, last?.weak ?? new Map()),
      weakFrom: last ? { attemptId: last.attemptId, reviewedAt: last.reviewedAt } : null,
    });
  }

  /** The newest try of this exercise with a machine reading on it, this one included. */
  private async lastReview(
    current: Attempt,
  ): Promise<{ attemptId: string; reviewedAt: Date | null; weak: Map<string, Set<string>> } | null> {
    const { items } = await this.attempts.findAllByUser(current.userId, {
      exerciseId: current.exerciseId,
      limit: RECENT_TRIES,
      offset: 0,
    });
    const capability = learnerReviewCapability(READ_ALOUD);
    for (const attempt of items) {
      // As the learner's own review screen: a verdict that landed, or one waiting on the attempt.
      if (attempt.reviewedBy !== 'ai' && attempt.pendingAiVerdict() === null) continue;
      const review = await this.drafts.findByAttempt(attempt.id, capability);
      if (!review || review.status === 'FAILED' || !review.reading) continue;
      const weak = new Map<string, Set<string>>();
      for (const prompt of review.reading.prompts) {
        const words = prompt.pronunciation?.words ?? [];
        const remarked = review.items
          .filter((r) => r.itemId === prompt.itemId && r.aspect === 'pronunciation' && typeof r.wordIndex === 'number')
          .map((r) => r.wordIndex as number);
        weak.set(prompt.itemId, weakWordsOf(words, remarked));
      }
      return { attemptId: attempt.id, reviewedAt: attempt.reviewedAt, weak };
    }
    return null;
  }
}
