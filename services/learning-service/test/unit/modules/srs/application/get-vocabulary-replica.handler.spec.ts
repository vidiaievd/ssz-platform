import { jest } from '@jest/globals';
import { GetVocabularyReplicaHandler } from '../../../../../src/modules/srs/application/queries/get-vocabulary-replica.handler.js';
import { GetVocabularyReplicaQuery } from '../../../../../src/modules/srs/application/queries/get-vocabulary-replica.query.js';
import { ReviewCard } from '../../../../../src/modules/srs/domain/entities/review-card.entity.js';
import type { ISrsRepository } from '../../../../../src/modules/srs/domain/repositories/srs-repository.interface.js';
import type { ISrsLimitsPolicy } from '../../../../../src/modules/srs/application/ports/srs-limits-policy.port.js';
import type { IClock } from '../../../../../src/shared/application/ports/clock.port.js';

const NOW = new Date('2026-10-15T08:00:00Z');
const USER_ID = 'c3254eb9-3fb3-4559-9dbf-2cea12f40ed5';
const WORD_A = 'eb1aa566-c4e0-4ffa-8018-e9ce2abc5d08';
const WORD_B = '9f1c2f0e-6a2b-4d0e-8f3a-2d5f4a1b7c33';

function makeHandler(cards: ReviewCard[]) {
  const findByUserAndType = jest
    .fn<ISrsRepository['findByUserAndType']>()
    .mockImplementation(async (_userId, type) => cards.filter((c) => c.contentType === type));
  const getReviewedCount = jest.fn<ISrsLimitsPolicy['getReviewedCount']>().mockResolvedValue(12);
  const getDailyReviewLimit = jest
    .fn<ISrsLimitsPolicy['getDailyReviewLimit']>()
    .mockReturnValue(200);

  const repo = { findByUserAndType } as unknown as ISrsRepository;
  const limits = { getReviewedCount, getDailyReviewLimit } as unknown as ISrsLimitsPolicy;
  const clock: IClock = { now: () => NOW };

  return {
    handler: new GetVocabularyReplicaHandler(repo, limits, clock),
    findByUserAndType,
    getReviewedCount,
    getDailyReviewLimit,
  };
}

describe('GetVocabularyReplicaHandler', () => {
  it('returns every vocabulary card with its full state and no predictions', async () => {
    const fresh = ReviewCard.create(USER_ID, 'VOCABULARY_WORD', WORD_A, 'lexis', NOW);
    const known = ReviewCard.createSeeded(
      USER_ID,
      'VOCABULARY_WORD',
      WORD_B,
      'lexis',
      'DIAGNOSTIC_KNOWN',
      NOW,
    );
    const { handler, findByUserAndType } = makeHandler([fresh, known]);

    const result = await handler.execute(new GetVocabularyReplicaQuery(USER_ID));

    expect(findByUserAndType).toHaveBeenCalledWith(USER_ID, 'VOCABULARY_WORD');
    expect(result.cards.map((c) => c.contentId)).toEqual([WORD_A, WORD_B]);
    expect(result.cards[1]).toMatchObject({
      state: 'REVIEW',
      stability: 60,
      reps: expect.any(Number),
      lapses: expect.any(Number),
      elapsedDays: expect.any(Number),
      learningSteps: expect.any(Number),
      predicted: [],
    });
    expect(result.cards[1]).not.toHaveProperty('front');
  });

  it('carries the server time and the vocabulary budget of the day', async () => {
    const { handler, getReviewedCount, getDailyReviewLimit } = makeHandler([]);

    const result = await handler.execute(new GetVocabularyReplicaQuery(USER_ID));

    expect(result).toEqual({
      serverTime: NOW.toISOString(),
      reviewedToday: 12,
      dailyLimit: 200,
      cards: [],
    });
    // The words' own budget, not the day as a whole: rules have theirs.
    expect(getReviewedCount).toHaveBeenCalledWith(USER_ID, NOW, 'lexis');
    expect(getDailyReviewLimit).toHaveBeenCalledWith('lexis');
  });

  // 1.8-77: the phone shows this beside `/srs/due` without a track — the same budget.
  it('with scope `all` carries the budget of the day as a whole', async () => {
    const { handler, getReviewedCount, getDailyReviewLimit } = makeHandler([]);

    await handler.execute(new GetVocabularyReplicaQuery(USER_ID, 'all'));

    expect(getReviewedCount).toHaveBeenCalledWith(USER_ID, NOW, undefined);
    expect(getDailyReviewLimit).toHaveBeenCalledWith(undefined);
  });

  // 1.8-75 (OQ-137 (a)): the phone counts and reviews from a copy of every visible card.
  it('with scope `all` carries words, exercises and gaps as one queue by due date', async () => {
    const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000);
    const word = ReviewCard.create(USER_ID, 'VOCABULARY_WORD', WORD_A, 'lexis', at(2));
    const exercise = ReviewCard.create(USER_ID, 'EXERCISE', WORD_B, 'lexis', at(-3));
    const gap = ReviewCard.create(USER_ID, 'EXERCISE_GAP', `${WORD_B}#p1`, 'lexis', at(1));
    const { handler, findByUserAndType } = makeHandler([word, exercise, gap]);

    const result = await handler.execute(new GetVocabularyReplicaQuery(USER_ID, 'all'));

    expect(findByUserAndType.mock.calls.map((c) => c[1]).sort()).toEqual([
      'EXERCISE',
      'EXERCISE_GAP',
      'VOCABULARY_WORD',
    ]);
    expect(result.cards.map((c) => c.contentType)).toEqual([
      'EXERCISE',
      'EXERCISE_GAP',
      'VOCABULARY_WORD',
    ]);
  });

  it('never asks for shadow cards, whatever the scope', async () => {
    const { handler, findByUserAndType } = makeHandler([]);

    await handler.execute(new GetVocabularyReplicaQuery(USER_ID, 'all'));
    await handler.execute(new GetVocabularyReplicaQuery(USER_ID));

    const asked = findByUserAndType.mock.calls.map((c) => c[1]);
    expect(asked).not.toContain('GRAMMAR_ATOM');
    expect(asked).not.toContain('SOUND_ATOM');
  });
});
