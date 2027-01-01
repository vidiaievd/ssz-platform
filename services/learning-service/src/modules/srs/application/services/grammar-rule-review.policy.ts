import type { ReviewCard } from '../../domain/entities/review-card.entity.js';
import { parseGapCardContentId } from '../../domain/gap-card-id.js';
import type { GrammarRulePoolRef } from '../../../../shared/application/ports/content-client.port.js';

/*
 * How well a grammar rule is held, when it is worth reviewing, and in what order its exercises
 * come back (VoxOrd mobile redesign, plan 05 step 7 — the practice handoff's §10.2, owner's
 * decision of 2026-10-28 to decide it here rather than on the phone).
 *
 * Mastery is the memory of the rule's atoms (plan 91, 1.8-211): one card per fact, whichever
 * exercise or course rated it. An atom not started counts as 0, so one exercise out of fifteen
 * does not make a rule mastered. An atom no exercise of the pool asks about counts only once the
 * learner has practised it elsewhere — otherwise nothing could ever bring the rule to the top. A
 * rule with no atom to count is read by the exercises of its pool, all of them.
 *
 * Whether it is due is about what was practised, not about how much of the rule is left:
 * - stale: the practised part is under 70 % and nothing was practised for a week;
 * - mistakes: at least two pool exercises whose last review lapsed (RELEARNING).
 * The handoff's third, a fall from the peak, needs a mastery history nobody keeps, and is left out.
 * «Two wrong in the last five attempts» becomes «two lapsed exercises»: a card holds only its
 * latest state, and the attempts themselves live in exercise-engine.
 */

export const GRAMMAR_DUE_MASTERY_BELOW = 0.7;
export const GRAMMAR_DUE_STALE_DAYS = 7;
export const GRAMMAR_DUE_MISTAKES = 2;
export const GRAMMAR_REVIEW_POOL_LIMIT = 8;

const DAY_MS = 24 * 60 * 60 * 1000;

export type GrammarDueReason = 'stale' | 'mistakes';

export interface GrammarRuleCards {
  /** `EXERCISE` and `EXERCISE_GAP` cards; those of other exercises are ignored. */
  exerciseCards: ReviewCard[];
  /** `GRAMMAR_ATOM` cards; those of other rules are ignored. */
  atomCards: ReviewCard[];
}

export interface GrammarPoolSummary {
  poolSize: number;
  /** Pool exercises with a card of their own or on any of their gaps. */
  introducedCount: number;
  /** An exercise of the pool, or an atom of the rule in any course. */
  started: boolean;
  /** Over the whole rule: what is not started counts as 0. */
  averageRetrievability: number;
  /** Over the practised part alone; 0 when there is none. */
  practisedRetrievability: number;
  /** Pool exercises held at or above the threshold passed in. */
  masteredCount: number;
  /** The latest review of any pool exercise or atom of the rule; null when none. */
  lastPracticedAt: Date | null;
  /** Pool exercises whose last review lapsed, on the whole or on a gap. */
  strugglingCount: number;
}

function isStruggling(card: ReviewCard): boolean {
  return card.state === 'RELEARNING';
}

/**
 * The cards that stand for each exercise: its gaps' where it is graded gap by gap, else its own.
 * An exercise card left from before its template was graded that way is never rated again.
 */
function cardsByExercise(cards: ReviewCard[]): Map<string, ReviewCard[]> {
  const whole = new Map<string, ReviewCard[]>();
  const gaps = new Map<string, ReviewCard[]>();
  for (const card of cards) {
    if (card.contentType === 'EXERCISE') {
      whole.set(card.contentId, [card]);
      continue;
    }
    const exerciseId = parseGapCardContentId(card.contentId)?.exerciseId;
    if (exerciseId) gaps.set(exerciseId, [...(gaps.get(exerciseId) ?? []), card]);
  }
  return new Map([...whole, ...gaps]);
}

function latestReview(cards: ReviewCard[]): Date | null {
  let latest: Date | null = null;
  for (const { lastReviewedAt: at } of cards) {
    if (at && (!latest || at.getTime() > latest.getTime())) latest = at;
  }
  return latest;
}

function average(scores: number[]): number {
  return scores.length === 0 ? 0 : scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

export function summariseRule(
  pool: GrammarRulePoolRef,
  { exerciseCards, atomCards }: GrammarRuleCards,
  retrievabilityOf: (card: ReviewCard) => number,
  masteredFrom: number,
): GrammarPoolSummary {
  const byExercise = cardsByExercise(exerciseCards);
  const pooled = pool.exerciseIds.flatMap((id) => {
    const cards = byExercise.get(id);
    return cards ? [cards] : [];
  });
  const exerciseScores = pooled.map((cards) => average(cards.map(retrievabilityOf)));

  // A card added by hand and never rated is a wish to practise, not practice.
  const ratedAtoms = new Map(
    atomCards.filter((card) => card.lastReviewedAt !== null).map((card) => [card.contentId, card]),
  );
  const practisedAtoms = pool.atoms.flatMap(({ atomId }) => ratedAtoms.get(atomId) ?? []);
  const atomScores = practisedAtoms.map(retrievabilityOf);
  const atomCount = pool.atoms.filter(({ atomId, inPool }) => inPool || ratedAtoms.has(atomId)).length;

  const [scores, outOf] =
    atomCount > 0 ? [atomScores, atomCount] : [exerciseScores, pool.exerciseIds.length];

  return {
    poolSize: pool.exerciseIds.length,
    introducedCount: pooled.length,
    started: pooled.length > 0 || practisedAtoms.length > 0,
    averageRetrievability: outOf === 0 ? 0 : (average(scores) * scores.length) / outOf,
    practisedRetrievability: average(atomScores.length > 0 ? atomScores : exerciseScores),
    masteredCount: exerciseScores.filter((score) => score >= masteredFrom).length,
    lastPracticedAt: latestReview([...pooled.flat(), ...practisedAtoms]),
    strugglingCount: pooled.filter((cards) => cards.some(isStruggling)).length,
  };
}

/**
 * Why the rule is due; empty when it is not. A rule whose exercises here were never practised is
 * not due — it is new in this course, even when its atoms are known from another one.
 */
export function grammarDueReasons(summary: GrammarPoolSummary, now: Date): GrammarDueReason[] {
  if (summary.introducedCount === 0) return [];
  const reasons: GrammarDueReason[] = [];
  const idleDays = summary.lastPracticedAt
    ? (now.getTime() - summary.lastPracticedAt.getTime()) / DAY_MS
    : Infinity;
  if (summary.practisedRetrievability < GRAMMAR_DUE_MASTERY_BELOW && idleDays >= GRAMMAR_DUE_STALE_DAYS) {
    reasons.push('stale');
  }
  if (summary.strugglingCount >= GRAMMAR_DUE_MISTAKES) reasons.push('mistakes');
  return reasons;
}

/**
 * The exercises a review runs: lapsed cards first, then the longest unpractised (an
 * exercise without a card counts as never practised), ties in pool order. `cards` are the
 * `EXERCISE` and `EXERCISE_GAP` ones.
 */
export function orderReviewPool(
  exerciseIds: string[],
  cards: ReviewCard[],
  limit = GRAMMAR_REVIEW_POOL_LIMIT,
): string[] {
  const byExercise = cardsByExercise(cards);
  const ranked = exerciseIds.map((id, position) => {
    const own = byExercise.get(id) ?? [];
    return {
      id,
      position,
      struggling: own.some(isStruggling),
      lastAt: latestReview(own)?.getTime() ?? -Infinity,
    };
  });
  ranked.sort(
    (a, b) =>
      Number(b.struggling) - Number(a.struggling) || a.lastAt - b.lastAt || a.position - b.position,
  );
  return ranked.slice(0, limit).map((entry) => entry.id);
}
