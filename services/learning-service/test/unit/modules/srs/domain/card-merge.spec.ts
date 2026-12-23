import {
  survivorOf,
  type MergeCandidate,
} from '../../../../../src/modules/srs/domain/services/card-merge.js';

const at = (day: number) => new Date(Date.UTC(2026, 11, day));
const card = (over: Partial<MergeCandidate> = {}): MergeCandidate => ({
  state: 'REVIEW',
  reps: 3,
  lastReviewedAt: at(10),
  createdAt: at(1),
  ...over,
});

/** Whichever is asked about first. */
function expectSurvivor(stays: MergeCandidate, hidden: MergeCandidate) {
  expect(survivorOf(stays, hidden)).toBe(stays);
  expect(survivorOf(hidden, stays)).toBe(stays);
}

describe('survivorOf (plan 101, Р7)', () => {
  it('keeps the card that still takes ratings, even with fewer reviews', () => {
    expectSurvivor(card({ reps: 1 }), card({ state: 'SUSPENDED', reps: 20 }));
  });

  it('then the one with more reviews', () => {
    expectSurvivor(card({ reps: 5, lastReviewedAt: at(2) }), card({ reps: 4, lastReviewedAt: at(20) }));
  });

  it('then the one reviewed later; never reviewed is earliest', () => {
    expectSurvivor(card({ lastReviewedAt: at(11) }), card());
    expectSurvivor(card({ reps: 0 }), card({ reps: 0, lastReviewedAt: null }));
  });

  it('then the one introduced earlier', () => {
    expectSurvivor(card(), card({ createdAt: at(2) }));
  });

  it('orders two suspended cards the same way', () => {
    expectSurvivor(card({ state: 'SUSPENDED', reps: 5 }), card({ state: 'SUSPENDED' }));
  });
});
