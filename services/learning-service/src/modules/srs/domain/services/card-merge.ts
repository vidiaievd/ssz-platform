import type { ReviewCardState } from '../entities/review-card.entity.js';

export interface MergeCandidate {
  state: ReviewCardState;
  reps: number;
  lastReviewedAt: Date | null;
  createdAt: Date;
}

/**
 * Which of two cards on one fact stays (plan 101, Р7). They are not averaged: the first by this
 * order keeps its own schedule — not suspended, more reviews, reviewed later, introduced earlier.
 *
 * A suspended card gives way even with more reviews: it takes no ratings, so keeping it would stop
 * recording this fact in every course at once, and silently.
 */
export function survivorOf<T extends MergeCandidate>(a: T, b: T): T {
  const order =
    Number(a.state === 'SUSPENDED') - Number(b.state === 'SUSPENDED') ||
    b.reps - a.reps ||
    (b.lastReviewedAt?.getTime() ?? 0) - (a.lastReviewedAt?.getTime() ?? 0) ||
    a.createdAt.getTime() - b.createdAt.getTime();
  return order <= 0 ? a : b;
}
