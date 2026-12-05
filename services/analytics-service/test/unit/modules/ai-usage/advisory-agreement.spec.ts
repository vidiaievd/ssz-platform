import {
  advisoryFoldOf,
  aggregateAdvisoryAgreement,
  chosenRatingOf,
  type AdvisoryAgreementRow,
} from '../../../../src/modules/ai-usage/domain/advisory-agreement.js';

// Plan 91, 1.8-91, step 5.
const requested = {
  attemptId: 'a1',
  userId: 'u1',
  exerciseId: 'e1',
  templateCode: 'translate_to_target',
  submittedAt: '2026-12-05T23:30:00.000Z',
};

const rating = (score: number, extra: object = {}) => ({
  userId: 'u1',
  exerciseId: 'e1',
  score,
  completed: true,
  selfRated: true,
  advisoryRequested: true,
  templateCode: 'translate_to_target',
  attemptedAt: '2026-12-05T23:30:00.000Z',
  ...extra,
});

describe('advisoryFoldOf', () => {
  it('counts a request on its hand-in day, with no model and no ratings', () => {
    expect(advisoryFoldOf('exercise.attempt.advisory_requested', requested)).toEqual({
      day: '2026-12-05',
      templateCode: 'translate_to_target',
      modelId: null,
      promptVersion: null,
      suggestedRating: null,
      chosenRating: null,
      column: 'requested',
    });
  });

  it('counts a rating beside a suggestion on the hand-in day, not the rating day', () => {
    const fold = advisoryFoldOf(
      'exercise.attempt.completed',
      rating(70, {
        aiSuggestion: { rating: 'GOOD', agreed: false, modelId: 'm1', promptVersion: 'review_direct@2' },
      }),
    );
    expect(fold).toEqual({
      day: '2026-12-05',
      templateCode: 'translate_to_target',
      modelId: 'm1',
      promptVersion: 'review_direct@2',
      suggestedRating: 'GOOD',
      chosenRating: 'HARD',
      column: 'rated',
    });
  });

  it('counts a rating given before a review was ready, without a model', () => {
    expect(advisoryFoldOf('exercise.attempt.completed', rating(0))).toMatchObject({
      modelId: null,
      suggestedRating: null,
      chosenRating: 'AGAIN',
      column: 'rated',
    });
  });

  it('takes a suggestion from an older engine that names no model', () => {
    expect(
      advisoryFoldOf('exercise.attempt.completed', rating(90, { aiSuggestion: { rating: 'GOOD', agreed: true } })),
    ).toMatchObject({ modelId: null, suggestedRating: 'GOOD', chosenRating: 'GOOD' });
  });

  it.each([
    ['a plain self-rating', rating(90, { advisoryRequested: undefined })],
    ["a teacher's verdict", rating(90, { selfRated: undefined })],
    ['no hand-in day', rating(90, { attemptedAt: undefined })],
    ['no score', rating(90, { score: null })],
  ])('adds nothing for %s', (_label, payload) => {
    expect(advisoryFoldOf('exercise.attempt.completed', payload)).toBeNull();
  });

  it('adds nothing for a request without a day, or another routing key', () => {
    expect(advisoryFoldOf('exercise.attempt.advisory_requested', { ...requested, submittedAt: 'soon' })).toBeNull();
    expect(advisoryFoldOf('exercise.attempt.reviewed', requested)).toBeNull();
    expect(advisoryFoldOf('exercise.attempt.advisory_requested', null)).toBeNull();
  });
});

describe('chosenRatingOf', () => {
  it("reads the engine's 90 / 70 / 0 with learning's bands", () => {
    expect(chosenRatingOf(90)).toBe('GOOD');
    expect(chosenRatingOf(70)).toBe('HARD');
    expect(chosenRatingOf(0)).toBe('AGAIN');
    expect(chosenRatingOf(101)).toBeNull();
    expect(chosenRatingOf('90')).toBeNull();
  });
});

describe('aggregateAdvisoryAgreement', () => {
  const row = (r: Partial<AdvisoryAgreementRow>): AdvisoryAgreementRow => ({
    templateCode: 'translate_to_target',
    modelId: null,
    suggestedRating: null,
    chosenRating: null,
    requested: 0,
    rated: 0,
    ...r,
  });

  it('counts agreement over confirmed ratings and unconfirmed over requests', () => {
    const result = aggregateAdvisoryAgreement([
      row({ requested: 10 }),
      row({ modelId: 'm1', suggestedRating: 'GOOD', chosenRating: 'GOOD', rated: 4 }),
      row({ modelId: 'm1', suggestedRating: 'AGAIN', chosenRating: 'HARD', rated: 2 }),
      row({ chosenRating: 'HARD', rated: 1 }),
      row({ templateCode: 'writing_task', requested: 3 }),
    ]);

    expect(result.totals).toEqual({
      requested: 13,
      rated: 7,
      ratedWithoutSuggestion: 1,
      confirmed: 6,
      agreed: 4,
      unconfirmed: 6,
      unconfirmedRate: 0.4615,
      agreementRate: 0.6667,
    });

    const [translate, writing] = result.templates;
    expect(translate).toMatchObject({ templateCode: 'translate_to_target', requested: 10, unconfirmed: 3, unconfirmedRate: 0.3 });
    expect(translate.models).toEqual([
      {
        modelId: 'm1',
        confirmed: 6,
        agreed: 4,
        agreementRate: 0.6667,
        matrix: [
          { suggested: 'GOOD', chosen: 'GOOD', count: 4 },
          { suggested: 'AGAIN', chosen: 'HARD', count: 2 },
        ],
      },
    ]);
    expect(writing).toMatchObject({ templateCode: 'writing_task', requested: 3, rated: 0, unconfirmed: 3, agreementRate: null, models: [] });
  });

  it('never reads below zero unconfirmed — ratings of requests outside the range', () => {
    const result = aggregateAdvisoryAgreement([row({ chosenRating: 'GOOD', rated: 2 })]);
    expect(result.totals).toMatchObject({ requested: 0, unconfirmed: 0, unconfirmedRate: null });
  });

  it('answers empty with nothing folded', () => {
    expect(aggregateAdvisoryAgreement([])).toEqual({
      totals: {
        requested: 0,
        rated: 0,
        ratedWithoutSuggestion: 0,
        confirmed: 0,
        agreed: 0,
        unconfirmed: 0,
        unconfirmedRate: null,
        agreementRate: null,
      },
      templates: [],
    });
  });
});
