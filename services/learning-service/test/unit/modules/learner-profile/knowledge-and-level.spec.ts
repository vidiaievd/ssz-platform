import {
  isChecked,
  ruleState,
  wordState,
  type CardFacts,
} from '../../../../src/modules/learner-profile/domain/knowledge-state.js';
import {
  countByLevel,
  estimateLevel,
  type LevelCounts,
} from '../../../../src/modules/learner-profile/domain/skill-level.js';
import type { CefrLevel } from '../../../../src/modules/learner-profile/domain/profile-settings.js';

const DAY = new Date('2026-12-30T10:00:00Z');
const card = (over: Partial<CardFacts> = {}): CardFacts => ({
  stability: 30,
  lastReviewedAt: DAY,
  lastRecalledAt: DAY,
  lastRecallMissedAt: null,
  ...over,
});

describe('ruleState (plan 105, §3)', () => {
  it('has no data without a card, and «not known» only from the test', () => {
    expect(ruleState(null)).toBe('no_data');
    expect(ruleState(null, true)).toBe('not_known');
  });

  it('is known from 21 days on with a right answer given without options', () => {
    expect(ruleState(card({ stability: 21 }))).toBe('known');
    expect(ruleState(card({ stability: 20.9 }))).toBe('learning');
    expect(ruleState(card({ stability: 200, lastRecalledAt: null }))).toBe('learning');
  });

  it('is not known while the last answer without options was wrong (OQ-226)', () => {
    const before = new Date(DAY.getTime() - 1000);
    const after = new Date(DAY.getTime() + 1000);
    expect(ruleState(card({ lastRecallMissedAt: after }))).toBe('learning');
    expect(ruleState(card({ lastRecallMissedAt: before }))).toBe('known');
  });

  it('believes the card over an older miss in the test', () => {
    expect(ruleState(card(), true)).toBe('known');
    expect(ruleState(card({ stability: 2 }), true)).toBe('learning');
  });
});

describe('wordState', () => {
  it('goes by memory alone', () => {
    expect(wordState(null)).toBe('no_data');
    expect(wordState(card({ lastRecalledAt: null }))).toBe('known');
    expect(wordState(card({ stability: 5 }))).toBe('learning');
  });
});

describe('isChecked', () => {
  it('does not count a card nobody has answered', () => {
    const added = card({ stability: 0, lastReviewedAt: null, lastRecalledAt: null });
    expect(isChecked(ruleState(added), added)).toBe(false);
    expect(isChecked('no_data', null)).toBe(false);
    expect(isChecked('not_known', null)).toBe(true);
    expect(isChecked('known', card())).toBe(true);
  });
});

describe('countByLevel', () => {
  it('counts each state, lowest level first', () => {
    const added = card({ stability: 0, lastReviewedAt: null });
    const item = (level: CefrLevel, c: CardFacts | null, missed = false) => ({
      level,
      card: c,
      state: ruleState(c, missed),
    });
    expect(
      countByLevel([
        item('B1', card()),
        item('A2', card({ stability: 3 })),
        item('A2', added),
        item('A2', null, true),
        item('A2', null),
      ]),
    ).toEqual([
      { level: 'A2', checked: 2, known: 0, learning: 2, notKnown: 1 },
      { level: 'B1', checked: 1, known: 1, learning: 0, notKnown: 0 },
    ]);
  });
});

describe('estimateLevel (plan 105, §3)', () => {
  const at = (level: CefrLevel, known: number, checked: number): LevelCounts => ({
    level,
    checked,
    known,
    learning: checked - known,
    notKnown: 0,
  });

  it('needs ten checked: nine are too little, ten are enough', () => {
    expect(estimateLevel([at('A2', 9, 9)])).toEqual({ level: null, reason: 'too_little_data' });
    expect(estimateLevel([at('A2', 10, 10)])).toEqual({ level: 'A2', reason: null });
    expect(estimateLevel([])).toEqual({ level: null, reason: 'too_little_data' });
  });

  it('needs 80 % of the checked ones known', () => {
    expect(estimateLevel([at('A2', 8, 10)]).level).toBe('A2');
    expect(estimateLevel([at('A2', 12, 15)]).level).toBe('A2');
    expect(estimateLevel([at('A2', 7, 10)])).toEqual({ level: null, reason: 'not_confirmed' });
  });

  it('takes the highest confirmed level', () => {
    expect(estimateLevel([at('A1', 10, 10), at('A2', 20, 22), at('B1', 9, 10)]).level).toBe('B1');
  });

  it('is not held by a lower level nobody checked', () => {
    expect(estimateLevel([at('A1', 0, 3), at('B1', 18, 22)]).level).toBe('B1');
  });

  it('is held by a lower level that was checked and failed', () => {
    expect(estimateLevel([at('A1', 10, 10), at('A2', 5, 10), at('B1', 20, 20)]).level).toBe('A1');
    expect(estimateLevel([at('A2', 5, 10), at('B1', 20, 20)])).toEqual({
      level: null,
      reason: 'not_confirmed',
    });
  });

  it('reads the levels in their own order, not in the order given', () => {
    expect(estimateLevel([at('B1', 20, 20), at('A2', 1, 10)]).level).toBeNull();
  });
});
