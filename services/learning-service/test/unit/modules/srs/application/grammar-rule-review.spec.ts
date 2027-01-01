import { jest } from '@jest/globals';
import {
  ReviewCard,
  type ReviewCardState,
  type SrsContentType,
} from '../../../../../src/modules/srs/domain/entities/review-card.entity.js';
import type { ISrsRepository } from '../../../../../src/modules/srs/domain/repositories/srs-repository.interface.js';
import type { ISrsScheduler } from '../../../../../src/modules/srs/application/ports/srs-scheduler.port.js';
import type { IContentClient } from '../../../../../src/shared/application/ports/content-client.port.js';
import { ContentClientError } from '../../../../../src/shared/application/ports/content-client.port.js';
import { ContentRef } from '../../../../../src/shared/domain/value-objects/content-ref.js';
import { Result } from '../../../../../src/shared/kernel/result.js';
import { GrammarRuleMasteryService } from '../../../../../src/modules/srs/application/services/grammar-rule-mastery.service.js';
import {
  grammarDueReasons,
  orderReviewPool,
  summariseRule,
} from '../../../../../src/modules/srs/application/services/grammar-rule-review.policy.js';

const NOW = new Date('2026-10-28T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const USER_ID = 'c3254eb9-3fb3-4559-9dbf-2cea12f40ed5';
const COURSE_ID = 'aaaaaaaa-bbbb-4000-8000-000000000001';
const MODULE_ID = 'aaaaaaaa-bbbb-4000-8000-000000000002';
const RULE_A = 'bbbbbbbb-0000-4000-8000-00000000000a';
const RULE_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const RULE_C = 'bbbbbbbb-0000-4000-8000-00000000000c';

function card(
  contentId: string,
  state: ReviewCardState,
  lastReviewedDaysAgo: number | null,
  userId = USER_ID,
  contentType: SrsContentType = 'EXERCISE',
): ReviewCard {
  return ReviewCard.reconstitute({
    id: `card-${contentId}`,
    userId,
    contentType,
    contentId,
    track: 'lexis',
    state,
    dueAt: NOW,
    stability: 1,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 1,
    lapses: state === 'RELEARNING' ? 1 : 0,
    learningSteps: 0,
    lastReviewedAt: lastReviewedDaysAgo === null ? null : new Date(NOW.getTime() - lastReviewedDaysAgo * DAY),
    lastRecalledAt: null,
    lastRecallMissedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  });
}

const gap = (id: string, state: ReviewCardState, daysAgo: number | null) =>
  card(id, state, daysAgo, USER_ID, 'EXERCISE_GAP');
const atom = (id: string, state: ReviewCardState, daysAgo: number | null) =>
  card(id, state, daysAgo, USER_ID, 'GRAMMAR_ATOM');
const asked = (...ids: string[]) => ids.map((atomId) => ({ atomId, inPool: true }));

/** A rule without atoms: read by its exercises. */
const byExercises = (exerciseIds: string[], exerciseCards: ReviewCard[], of: (c: ReviewCard) => number) =>
  summariseRule({ exerciseIds, atoms: [] }, { exerciseCards, atomCards: [] }, of, 0.8);

describe('grammar rule review policy', () => {
  const half = () => 0.5;

  it('summarises only the cards in the pool, with the latest review', () => {
    const cards = [card('e1', 'REVIEW', 10), card('e2', 'RELEARNING', 3), card('other', 'REVIEW', 0)];
    const summary = byExercises(['e1', 'e2', 'e3', 'e4'], cards, half);
    expect(summary).toEqual({
      poolSize: 4,
      introducedCount: 2,
      started: true,
      // Over the whole pool, not over the two that were started.
      averageRetrievability: 0.25,
      practisedRetrievability: 0.5,
      masteredCount: 0,
      lastPracticedAt: new Date(NOW.getTime() - 3 * DAY),
      strugglingCount: 1,
    });
  });

  it('is not due when nothing was practised', () => {
    expect(grammarDueReasons(byExercises(['e1'], [], half), NOW)).toEqual([]);
  });

  it('is stale under 70 % after a week without practice, not before', () => {
    const week = byExercises(['e1'], [card('e1', 'REVIEW', 7)], () => 0.69);
    const sixDays = byExercises(['e1'], [card('e1', 'REVIEW', 6)], () => 0.69);
    const strong = byExercises(['e1'], [card('e1', 'REVIEW', 30)], () => 0.7);
    expect(grammarDueReasons(week, NOW)).toEqual(['stale']);
    expect(grammarDueReasons(sixDays, NOW)).toEqual([]);
    expect(grammarDueReasons(strong, NOW)).toEqual([]);
  });

  it('is due on two lapsed cards whatever the mastery', () => {
    const cards = [card('e1', 'RELEARNING', 0), card('e2', 'RELEARNING', 1)];
    expect(grammarDueReasons(byExercises(['e1', 'e2'], cards, () => 0.9), NOW)).toEqual(['mistakes']);
    expect(grammarDueReasons(byExercises(['e1', 'e2'], cards.slice(0, 1), () => 0.9), NOW)).toEqual([]);
  });

  it('is not due for being unfinished: only what was practised can fade', () => {
    const summary = byExercises(['e1', 'e2', 'e3'], [card('e1', 'REVIEW', 30)], () => 0.9);
    expect(summary.averageRetrievability).toBeCloseTo(0.3);
    expect(grammarDueReasons(summary, NOW)).toEqual([]);
  });

  it('reads an exercise graded gap by gap by its gaps', () => {
    const cards = [card('e1', 'REVIEW', 90), gap('e1#1', 'REVIEW', 2), gap('e1#2', 'RELEARNING', 1), gap('x#1', 'REVIEW', 0)];
    const of = (c: ReviewCard) => ({ 'e1#1': 1, 'e1#2': 0.6 })[c.contentId] ?? 0;
    expect(byExercises(['e1'], cards, of)).toMatchObject({
      introducedCount: 1,
      averageRetrievability: 0.8,
      strugglingCount: 1,
      lastPracticedAt: new Date(NOW.getTime() - DAY),
    });
    expect(orderReviewPool(['e0', 'e1'], cards)).toEqual(['e1', 'e0']);
  });

  it('counts an atom not started as 0, and one nobody asks about only once practised', () => {
    const pool = { exerciseIds: ['e1'], atoms: [...asked('a', 'b'), { atomId: 'c', inPool: false }] };
    const strong = () => 1;
    const one = summariseRule(pool, { exerciseCards: [], atomCards: [atom('a', 'REVIEW', 1)] }, strong, 0.8);
    expect(one.averageRetrievability).toBe(0.5);
    const two = summariseRule(
      pool,
      { exerciseCards: [], atomCards: [atom('a', 'REVIEW', 1), atom('b', 'REVIEW', 1)] },
      strong,
      0.8,
    );
    expect(two.averageRetrievability).toBe(1);
    const elsewhere = summariseRule(
      pool,
      { exerciseCards: [], atomCards: [atom('c', 'REVIEW', 1)] },
      strong,
      0.8,
    );
    expect(elsewhere.averageRetrievability).toBeCloseTo(1 / 3);
  });

  it('does not take an atom added by hand and never rated for practice', () => {
    const pool = { exerciseIds: ['e1'], atoms: asked('a') };
    const summary = summariseRule(pool, { exerciseCards: [], atomCards: [atom('a', 'NEW', null)] }, half, 0.8);
    expect(summary).toMatchObject({ started: false, averageRetrievability: 0 });
  });

  it('orders lapsed first, then never practised, then oldest, and caps the pool', () => {
    const cards = [card('e1', 'REVIEW', 1), card('e2', 'RELEARNING', 0), card('e3', 'REVIEW', 20)];
    expect(orderReviewPool(['e1', 'e2', 'e3', 'e4'], cards)).toEqual(['e2', 'e4', 'e3', 'e1']);
    const many = Array.from({ length: 12 }, (_, i) => `x${i}`);
    expect(orderReviewPool(many, [])).toEqual(many.slice(0, 8));
  });
});

describe('GrammarRuleMasteryService — due rules and review', () => {
  function makeService(pools: Record<string, string[]>, cards: ReviewCard[], retrievability: Record<string, number>, atoms: Record<string, string[]> = {}) {
    const contentClient = {
      getCourseLeafItems: jest.fn<IContentClient['getCourseLeafItems']>().mockResolvedValue(
        Result.ok([
          { ref: ContentRef.create('LESSON', 'cccccccc-0000-4000-8000-000000000001').value, moduleId: MODULE_ID, isRequired: true },
          ...[RULE_A, RULE_B, RULE_C].map((id) => ({
            ref: ContentRef.create('GRAMMAR_RULE', id).value,
            moduleId: MODULE_ID,
            isRequired: true,
          })),
        ]),
      ),
      getGrammarRulePool: jest
        .fn<IContentClient['getGrammarRulePool']>()
        .mockImplementation(async (ruleId) =>
          Result.ok({ exerciseIds: pools[ruleId] ?? [], atoms: asked(...(atoms[ruleId] ?? [])) }),
        ),
    } as unknown as IContentClient;
    const findByUserAndContents = jest
      .fn<ISrsRepository['findByUserAndContents']>()
      .mockImplementation(async (userId, contentType, ids) =>
        cards.filter((c) => c.userId === userId && c.contentType === contentType && ids.includes(c.contentId)),
      );
    const findGapCardsOfExercises = jest
      .fn<ISrsRepository['findGapCardsOfExercises']>()
      .mockImplementation(async (userId, ids) =>
        cards.filter(
          (c) => c.userId === userId && c.contentType === 'EXERCISE_GAP' && ids.includes(c.contentId.split('#')[0]),
        ),
      );
    const repo = { findByUserAndContents, findGapCardsOfExercises } as unknown as ISrsRepository;
    const scheduler = {
      getRetrievability: (c: ReviewCard) => retrievability[c.contentId] ?? 0,
    } as unknown as ISrsScheduler;
    return { service: new GrammarRuleMasteryService(contentClient, repo, scheduler), findByUserAndContents, findGapCardsOfExercises, contentClient };
  }

  it('lists only due rules, lowest mastery first, with one read per card type', async () => {
    const { service, findByUserAndContents, findGapCardsOfExercises } = makeService(
      { [RULE_A]: ['a1'], [RULE_B]: ['b1'], [RULE_C]: ['c1'] },
      [card('a1', 'REVIEW', 10), card('b1', 'REVIEW', 10), card('c1', 'REVIEW', 1)],
      { a1: 0.6, b1: 0.3, c1: 0.1 },
    );

    const result = await service.getDueForCourse(USER_ID, COURSE_ID, NOW);

    expect(result.value.rules.map((r) => [r.grammarRuleId, r.moduleId, r.dueReasons])).toEqual([
      [RULE_B, MODULE_ID, ['stale']],
      [RULE_A, MODULE_ID, ['stale']],
    ]);
    // Exercises and atoms, then gaps — however many rules the course has.
    expect(findByUserAndContents).toHaveBeenCalledTimes(2);
    expect(findGapCardsOfExercises).toHaveBeenCalledTimes(1);
  });

  it('fails when a pool cannot be read', async () => {
    const { service, contentClient } = makeService({}, [], {});
    (contentClient.getGrammarRulePool as jest.Mock<IContentClient['getGrammarRulePool']>)
      .mockResolvedValueOnce(Result.fail(new ContentClientError('down')));

    const result = await service.getDueForCourse(USER_ID, COURSE_ID, NOW);

    expect(result.isFail).toBe(true);
  });

  it("gives a rule's review pool and state, ignoring another learner's cards", async () => {
    const { service } = makeService(
      { [RULE_A]: ['a1', 'a2', 'a3'] },
      [card('a1', 'REVIEW', 2), card('a3', 'RELEARNING', 0), card('a2', 'RELEARNING', 0, 'someone-else')],
      { a1: 0.8, a3: 0.4 },
    );

    const result = await service.getReview(USER_ID, RULE_A, NOW);

    expect(result.value).toEqual({
      grammarRuleId: RULE_A,
      poolSize: 3,
      introducedCount: 2,
      averageRetrievability: expect.closeTo(0.4, 5),
      lastPracticedAt: NOW.toISOString(),
      strugglingCount: 1,
      dueReasons: [],
      reviewPool: ['a3', 'a2', 'a1'],
    });
  });

  // Plan 91, 1.8-211 — the three ways the percent was wrong.
  describe('mastery', () => {
    const pool15 = Array.from({ length: 15 }, (_, i) => `p${i}`);

    it('one exercise out of fifteen does not master a rule', async () => {
      const { service } = makeService({ [RULE_A]: pool15 }, [card('p0', 'REVIEW', 1)], { p0: 0.92 });
      const { value } = await service.getMastery(USER_ID, RULE_A, NOW);
      expect(value.status).toBe('LEARNING');
      expect(value.averageRetrievability).toBeCloseTo(0.92 / 15);
    });

    it('sees an exercise graded gap by gap', async () => {
      const { service } = makeService(
        { [RULE_A]: ['p0', 'p1'] },
        [gap('p0#1', 'REVIEW', 1), gap('p0#2', 'REVIEW', 1)],
        { 'p0#1': 1, 'p0#2': 0.8 },
      );
      const { value } = await service.getMastery(USER_ID, RULE_A, NOW);
      expect(value).toMatchObject({ status: 'LEARNING', introducedCount: 1, averageRetrievability: 0.45 });
    });

    it('an atom practised in another course counts in this one', async () => {
      const { service } = makeService(
        { [RULE_A]: pool15 },
        [atom('nb:passive.s-form', 'REVIEW', 1)],
        { 'nb:passive.s-form': 0.95 },
        { [RULE_A]: ['nb:passive.s-form', 'nb:passive.bli'] },
      );
      const { value } = await service.getMastery(USER_ID, RULE_A, NOW);
      expect(value).toMatchObject({ status: 'LEARNING', introducedCount: 0, averageRetrievability: 0.475 });
    });

    it('is mastered once every atom is held, however many exercises are left', async () => {
      const { service } = makeService({ [RULE_A]: pool15 }, [atom('a', 'REVIEW', 1)], { a: 0.9 }, { [RULE_A]: ['a'] });
      expect((await service.getMastery(USER_ID, RULE_A, NOW)).value.status).toBe('MASTERED');
    });

    it('is not started without a card', async () => {
      const { service } = makeService({ [RULE_A]: pool15 }, [], {}, { [RULE_A]: ['a'] });
      expect((await service.getMastery(USER_ID, RULE_A, NOW)).value).toMatchObject({
        status: 'NOT_STARTED',
        averageRetrievability: 0,
      });
    });
  });
});
