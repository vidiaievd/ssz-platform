import { Attempt } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';
import { AttemptScoredEvent } from '../../../../src/modules/attempts/domain/events/attempt-scored.event.js';
import { InvalidAttemptTransitionError } from '../../../../src/modules/attempts/domain/exceptions/attempt.errors.js';
import { AttemptMapper } from '../../../../src/modules/attempts/infrastructure/persistence/attempt.mapper.js';

// Plan 91, step 1a.3c — the learner closes work nobody reviews with their own rating.
const closed = (templateCode = 'writing_task') => {
  const attempt = Attempt.create({
    userId: 'user-1',
    exerciseId: 'ex-1',
    templateCode,
    targetLanguage: 'no',
    difficultyLevel: 'B1',
    checkMode: 'PRACTICE',
    practicedAtoms: [{ atomType: 'vocabulary_item', atomId: 'word-1' }],
    axes: { skills: ['written'], focus: ['grammar'], modality: 'production' },
    itemTargets: [
      { itemKey: null, atomType: 'grammar_rule_atom', atomId: 'atom-1', role: 'focus' },
      { itemKey: 'p1', atomType: 'sound', atomId: 'nb:kj', role: 'focus' },
    ],
  });
  attempt.submit({}, 'h', new Date('2026-11-20T10:00:00Z'));
  attempt.closeWithoutReviewer();
  attempt.clearDomainEvents();
  return attempt;
};

const scoredEventOf = (attempt: Attempt) =>
  attempt.getDomainEvents().find((e) => e instanceof AttemptScoredEvent) as AttemptScoredEvent;

describe('Attempt.rateSelf()', () => {
  it.each([
    ['GOOD', 90, true],
    ['HARD', 70, true],
    ['AGAIN', 0, false],
  ] as const)('%s travels as score %d, passed %s, marked selfRated', (rating, score, passed) => {
    const attempt = closed();
    const now = new Date('2026-11-21T08:00:00Z');
    expect(attempt.rateSelf(rating, {}, now).isOk).toBe(true);

    expect(attempt.selfRating).toBe(rating);
    expect(attempt.selfRatedAt).toEqual(now);
    const payload = scoredEventOf(attempt).payload;
    expect(payload).toMatchObject({
      score,
      passed,
      completed: true,
      selfRated: true,
      templateCode: 'writing_task',
      practicedAtoms: [{ atomType: 'vocabulary_item', atomId: 'word-1' }],
      targets: [{ atomType: 'grammar_rule_atom', atomId: 'atom-1', role: 'focus' }],
    });
    expect(payload.gapResults).toBeUndefined();
    expect(payload.reviewOutcome).toBeUndefined();
  });

  it('leaves the attempt NO_REVIEWER and unscored', () => {
    const attempt = closed();
    attempt.rateSelf('GOOD');
    expect(attempt.status).toBe('NO_REVIEWER');
    expect(attempt.scoreValue).toBeNull();
    expect(attempt.passed).toBeNull();
  });

  it('is dated by the hand-in, not by the moment of rating', () => {
    const attempt = closed();
    attempt.rateSelf('HARD', {}, new Date('2026-11-25T08:00:00Z'));
    expect(scoredEventOf(attempt).payload.attemptedAt).toBe('2026-11-20T10:00:00.000Z');
  });

  it('rates the prompts it is given, each with its own addresses', () => {
    const attempt = closed('read_aloud');
    attempt.rateSelf('HARD', { gapKeys: ['p1', 'p2'] });
    expect(scoredEventOf(attempt).payload.gapResults).toEqual([
      {
        gapKey: 'p1',
        correct: true,
        score: 70,
        targets: [{ atomType: 'sound', atomId: 'nb:kj', role: 'focus' }],
      },
      { gapKey: 'p2', correct: true, score: 70 },
    ]);
  });

  it('is given once', () => {
    const attempt = closed();
    attempt.rateSelf('GOOD');
    attempt.clearDomainEvents();
    const again = attempt.rateSelf('AGAIN');
    expect(again.isFail).toBe(true);
    expect(again.error).toBeInstanceOf(InvalidAttemptTransitionError);
    expect(attempt.selfRating).toBe('GOOD');
    expect(attempt.getDomainEvents()).toHaveLength(0);
  });

  it('refuses work that is not NO_REVIEWER', () => {
    const open = Attempt.create({
      userId: 'user-1',
      exerciseId: 'ex-1',
      templateCode: 'writing_task',
      targetLanguage: 'no',
      difficultyLevel: 'B1',
      checkMode: 'PRACTICE',
      practicedAtoms: [],
      axes: { skills: [], focus: [] },
    });
    expect(open.rateSelf('GOOD').isFail).toBe(true);
    open.submit({}, 'h');
    open.routeForReview();
    expect(open.rateSelf('GOOD').isFail).toBe(true);
    expect(open.selfRating).toBeNull();
  });

  it('refuses a word that is not one of the three', () => {
    const attempt = closed();
    expect(attempt.rateSelf('EASY' as never).isFail).toBe(true);
    expect(attempt.selfRating).toBeNull();
  });

  it('survives the round trip through persistence', () => {
    const attempt = closed();
    attempt.rateSelf('AGAIN', {}, new Date('2026-11-21T08:00:00Z'));
    const back = AttemptMapper.toDomain(AttemptMapper.toPersistence(attempt) as never);
    expect(back.selfRating).toBe('AGAIN');
    expect(back.selfRatedAt).toEqual(new Date('2026-11-21T08:00:00Z'));
  });

  it('reads an unknown stored value as no rating', () => {
    const row = { ...AttemptMapper.toPersistence(closed()), selfRating: 'EASY' };
    expect(AttemptMapper.toDomain(row as never).selfRating).toBeNull();
  });
});
