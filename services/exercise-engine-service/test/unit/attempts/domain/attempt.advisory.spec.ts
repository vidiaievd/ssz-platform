import { Attempt } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';
import { AttemptScoredEvent } from '../../../../src/modules/attempts/domain/events/attempt-scored.event.js';
import { AttemptAdvisoryRequestedEvent } from '../../../../src/modules/attempts/domain/events/attempt-advisory-requested.event.js';
import { AttemptCompletedUnscoredEvent } from '../../../../src/modules/attempts/domain/events/attempt-completed-unscored.event.js';
import {
  ADVISORY_GOOD_SCORE,
  ADVISORY_WAIT_MS,
  advisoryView,
  readAiAdvisory,
  suggestedRatingOf,
  type AiAdvisorySettlement,
} from '../../../../src/modules/attempts/domain/ai-advisory.js';
import { AttemptMapper } from '../../../../src/modules/attempts/infrastructure/persistence/attempt.mapper.js';

// Plan 91, 1.8-91, step 4 — a model reads self-study work in advisory mode and suggests a rating.
const submitted = (schoolId: string | null = null) => {
  const attempt = Attempt.create({
    userId: 'user-1',
    exerciseId: 'ex-1',
    templateCode: 'translate_to_target',
    targetLanguage: 'nb',
    difficultyLevel: 'B1',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    axes: { skills: ['written'], focus: ['grammar'], modality: 'production' },
  });
  if (schoolId) attempt.backfillReviewContext({ schoolId });
  attempt.submit({}, 'h', new Date('2026-12-05T10:00:00Z'));
  attempt.clearDomainEvents();
  return attempt;
};

const ready = (overrides: Partial<AiAdvisorySettlement> = {}): AiAdvisorySettlement => ({
  status: 'ready',
  outcome: 'approved',
  score: 75,
  suggestedRating: 'HARD',
  summary: 'Godt, men se på ordstillingen.',
  items: [{ itemId: 's1', sentenceIndex: 1, aspect: 'order', fragment: 'bor her', comment: 'V2', suggestion: null }],
  marks: null,
  speech: null,
  speechMarks: [],
  availableAt: null,
  errorCode: null,
  aiCallId: '11111111-1111-4111-8111-111111111111',
  providerId: null,
  modelId: null,
  promptVersion: 'review_direct@2',
  ...overrides,
});

const scoredPayload = (attempt: Attempt) =>
  (attempt.getDomainEvents().find((e) => e instanceof AttemptScoredEvent) as AttemptScoredEvent).payload;

describe('suggestedRatingOf', () => {
  it('approved at or above the bar → GOOD, below → HARD, returned → AGAIN', () => {
    expect(suggestedRatingOf('approved', 100)).toBe('GOOD');
    expect(suggestedRatingOf('approved', ADVISORY_GOOD_SCORE)).toBe('GOOD');
    expect(suggestedRatingOf('approved', ADVISORY_GOOD_SCORE - 1)).toBe('HARD');
    expect(suggestedRatingOf('approved', 0)).toBe('HARD');
    expect(suggestedRatingOf('returned', 100)).toBe('AGAIN');
  });
});

describe('Attempt.closeForAdvisory()', () => {
  it('closes as NO_REVIEWER, unscored, and asks for the review', () => {
    const attempt = submitted();
    const now = new Date('2026-12-05T10:00:01Z');
    expect(attempt.closeForAdvisory({ autoPassedItems: 1, totalItems: 2 }, null, now).isOk).toBe(true);

    expect(attempt.status).toBe('NO_REVIEWER');
    expect(attempt.scoreValue).toBeNull();
    expect(attempt.aiAdvisory).toMatchObject({ status: 'pending', requestedAt: now, settledAt: null });
    expect(attempt.aiAdvisoryChanged).toBe(true);

    const events = attempt.getDomainEvents();
    const unscored = events.find((e) => e instanceof AttemptCompletedUnscoredEvent) as AttemptCompletedUnscoredEvent;
    expect(unscored.payload).toMatchObject({ noReviewer: true, completed: false });
    const requested = events.find((e) => e instanceof AttemptAdvisoryRequestedEvent) as AttemptAdvisoryRequestedEvent;
    expect(requested.eventType).toBe('exercise.attempt.advisory_requested');
    expect(requested.payload).toEqual({
      attemptId: attempt.id,
      userId: 'user-1',
      exerciseId: 'ex-1',
      templateCode: 'translate_to_target',
      submittedAt: '2026-12-05T10:00:00.000Z',
    });
  });

  it('refuses a school\'s work — a teacher reviews it', () => {
    const attempt = submitted('school-1');
    expect(attempt.closeForAdvisory().isFail).toBe(true);
    expect(attempt.status).toBe('SUBMITTED');
    expect(attempt.aiAdvisory).toBeNull();
  });

  it('lets the learner rate at once, before any review — no suggestion travels', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    attempt.clearDomainEvents();
    expect(attempt.rateSelf('GOOD').isOk).toBe(true);
    expect(scoredPayload(attempt).aiSuggestion).toBeUndefined();
    // Analytics still learns the review was asked for — rated early, not left unconfirmed.
    expect(scoredPayload(attempt).advisoryRequested).toBe(true);
  });

  it('marks nothing on a plain self-rating', () => {
    const attempt = submitted();
    attempt.closeWithoutReviewer();
    attempt.clearDomainEvents();
    attempt.rateSelf('GOOD');
    expect(scoredPayload(attempt).advisoryRequested).toBeUndefined();
  });
});

describe('Attempt.settleAdvisory()', () => {
  it('settles once; a second write is ADVISORY_EXISTS', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    const now = new Date('2026-12-05T10:01:00Z');
    const first = attempt.settleAdvisory(ready(), now);
    expect(first.isOk && first.value).toMatchObject({ status: 'ready', suggestedRating: 'HARD', settledAt: now });
    const second = attempt.settleAdvisory(ready({ suggestedRating: 'GOOD' }));
    expect(second.isFail && second.error).toBe('ADVISORY_EXISTS');
    expect(attempt.aiAdvisory?.suggestedRating).toBe('HARD');
  });

  it('refuses an attempt nobody asked a review for', () => {
    const attempt = submitted();
    attempt.closeWithoutReviewer();
    const result = attempt.settleAdvisory(ready());
    expect(result.isFail && result.error).toBe('NO_ADVISORY_REQUESTED');
  });

  it('leaves the attempt as it was: NO_REVIEWER, unscored, nothing published', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    attempt.clearDomainEvents();
    attempt.settleAdvisory(ready());
    expect(attempt.status).toBe('NO_REVIEWER');
    expect(attempt.scoreValue).toBeNull();
    expect(attempt.getDomainEvents()).toHaveLength(0);
  });
});

describe('Attempt.rateSelf() after an advisory review', () => {
  it.each([
    ['HARD', 'HARD', true],
    ['GOOD', 'HARD', false],
    ['AGAIN', 'HARD', false],
  ] as const)('the learner\'s %s beside the suggested %s → agreed %s', (rating, suggested, agreed) => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    attempt.settleAdvisory(ready({ suggestedRating: suggested }));
    attempt.clearDomainEvents();
    attempt.rateSelf(rating);
    expect(scoredPayload(attempt)).toMatchObject({ selfRated: true, aiSuggestion: { rating: suggested, agreed } });
  });

  it('names the model that suggested, for analytics', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    attempt.settleAdvisory(ready({ modelId: 'model-1' }));
    attempt.clearDomainEvents();
    attempt.rateSelf('HARD');
    expect(scoredPayload(attempt)).toMatchObject({
      advisoryRequested: true,
      aiSuggestion: { rating: 'HARD', agreed: true, modelId: 'model-1', promptVersion: 'review_direct@2' },
    });
  });

  it('carries no suggestion when the review failed', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    attempt.settleAdvisory(ready({ status: 'failed', suggestedRating: null, errorCode: 'timeout' }));
    attempt.clearDomainEvents();
    attempt.rateSelf('GOOD');
    expect(scoredPayload(attempt).aiSuggestion).toBeUndefined();
  });
});

describe('advisoryView', () => {
  const requestedAt = new Date('2026-12-05T10:00:00Z');
  const pending = () => {
    const attempt = submitted();
    attempt.closeForAdvisory(undefined, null, requestedAt);
    return attempt.aiAdvisory;
  };

  it('is null when nothing was asked', () => {
    expect(advisoryView(null)).toBeNull();
  });

  it('pending while the model reads, unavailable past the wait', () => {
    expect(advisoryView(pending(), new Date(requestedAt.getTime() + 60_000))?.status).toBe('pending');
    expect(advisoryView(pending(), new Date(requestedAt.getTime() + ADVISORY_WAIT_MS))?.status).toBe('unavailable');
  });

  it('failed and refused read as unavailable, with nothing in them', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    attempt.settleAdvisory(ready({ status: 'refused', suggestedRating: null, errorCode: 'refused_quota' }));
    expect(advisoryView(attempt.aiAdvisory)).toEqual({
      status: 'unavailable',
      suggestedRating: null,
      comment: null,
      remarks: [],
      marks: null,
      speech: null,
      speechMarks: [],
      availableAt: null,
    });
  });

  it('says when reviews come back after a spent month, dates kept through the column (plan 104, Р6)', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    const availableAt = new Date('2027-01-14T00:00:00Z');
    attempt.settleAdvisory(ready({ status: 'refused', suggestedRating: null, errorCode: 'quota_exhausted', availableAt }));
    const back = readAiAdvisory(JSON.parse(JSON.stringify(AttemptMapper.advisoryToPersistence(attempt.aiAdvisory!))));
    expect(advisoryView(back)).toMatchObject({ status: 'unavailable', availableAt: '2027-01-14T00:00:00.000Z' });
  });

  it('reads a record written before plan 104 as one without speech', () => {
    const old = readAiAdvisory({ status: 'ready', requestedAt: '2026-12-05T10:00:00Z', suggestedRating: 'HARD', items: [] });
    expect(old).toMatchObject({ speech: null, speechMarks: [], availableAt: null });
  });

  it('ready carries the suggestion, the summary and the remarks', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    attempt.settleAdvisory(ready());
    expect(advisoryView(attempt.aiAdvisory)).toMatchObject({
      status: 'ready',
      suggestedRating: 'HARD',
      comment: 'Godt, men se på ordstillingen.',
      remarks: [{ itemId: 's1', aspect: 'order' }],
    });
  });
});

describe('AttemptMapper and the advisory column', () => {
  it('writes the column only when the record moved in this unit of work', () => {
    const attempt = submitted();
    expect('aiAdvisory' in AttemptMapper.toPersistence(attempt)).toBe(false);
    attempt.closeForAdvisory();
    const row = AttemptMapper.toPersistence(attempt);
    expect(row.aiAdvisory).toMatchObject({ status: 'pending' });
    expect(typeof (row.aiAdvisory as { requestedAt: unknown }).requestedAt).toBe('string');
  });

  it('a reloaded attempt rated by the learner does not write the column back', () => {
    const attempt = submitted();
    attempt.closeForAdvisory();
    const row = AttemptMapper.toPersistence(attempt);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const reloaded = AttemptMapper.toDomain(row as any);
    expect(reloaded.aiAdvisory?.status).toBe('pending');
    reloaded.rateSelf('GOOD');
    expect('aiAdvisory' in AttemptMapper.toPersistence(reloaded)).toBe(false);
  });

  it('reads back what it wrote, dates included; an unreadable value is null', () => {
    const attempt = submitted();
    attempt.closeForAdvisory(undefined, null, new Date('2026-12-05T10:00:00Z'));
    attempt.settleAdvisory(ready(), new Date('2026-12-05T10:01:00Z'));
    const back = readAiAdvisory(JSON.parse(JSON.stringify(AttemptMapper.advisoryToPersistence(attempt.aiAdvisory!))));
    expect(back).toEqual(attempt.aiAdvisory);
    expect(readAiAdvisory({ status: 'weird' })).toBeNull();
    expect(readAiAdvisory(null)).toBeNull();
  });
});
