// What a model may rule on a live answer — a `monologue` or a `dialogue` (plan 104).
//
// The model reads a transcript, never the sound. So it marks only the criteria a transcript shows
// (content, language, politeness); how the answer sounded — pronunciation, fluency — stays unmarked
// and is said to be so on the screen (Р8, OQ-207). A prompt nobody could make out is neither a
// zero nor a «no»: it is left out of the arithmetic altogether (§7, rule 4).
//
// Nothing here decides a mark; it says which marks count and what they add up to.

import type { RubricMarks, SnapshotCriterion } from '../writing-task/verdict.js';
import { scoreRubric } from '../writing-task/verdict.js';
import { hasMaterial } from './derive.js';
import type { ReadAloudContent } from './model.js';
import { markKey, marksOf } from './rubric.js';

/** The default rubric's own ids for the two criteria that are heard, whatever the author renames them to. */
const BY_EAR_IDS: ReadonlySet<string> = new Set(['pron', 'flow']);

/**
 * How a criterion the author added (its id is random) is named when it is about the sound, in the
 * languages courses are written in. Word beginnings, lower case. A guess in the safe direction: a
 * criterion taken for one by ear goes without the model's mark, while one missed would have the
 * model mark a sound it never heard.
 */
const BY_EAR_NAMES =
  /(^|[^\p{L}])(uttale|tonefall|intonasjon|trykk|flyt|tempo|pronunciation|intonation|fluency|pace|произнош|интонац|ударени|беглост|темп|вимов|інтонац|наголос|плавн|швидкіст)/iu;

/** Whether the criterion can only be judged by listening. */
export function isByEar(criterion: Pick<SnapshotCriterion, 'id' | 'name'>): boolean {
  return BY_EAR_IDS.has(criterion.id) || BY_EAR_NAMES.test(criterion.name);
}

/**
 * Whether a model may review this exercise's live answers at all: the author let a machine look at
 * the recordings and transcribe them, the learner speaks in their own words, and every prompt says
 * what is being answered. The counterpart of `machineCanCheck`, which is `read` only.
 */
export function machineCanReviewSpeech(ex: Pick<ReadAloudContent, 'mode' | 'prompts' | 'review'>): boolean {
  return (
    ex.mode !== 'read' &&
    ex.review.aiStage &&
    ex.review.ai.transcript &&
    ex.prompts.length > 0 &&
    ex.prompts.every((p) => hasMaterial(p, ex.mode))
  );
}

export interface SpeechPromptScore {
  itemId: string;
  points: number;
  max: number;
}

export interface SpeechReviewScore {
  /** The prompts reviewed, in the order given. */
  prompts: SpeechPromptScore[];
  points: number;
  max: number;
  /** `round(points / max × 100)`; null when there was nothing to mark. */
  percent: number | null;
  /** `itemId:criterionId` of every mark the model owes and did not give. */
  missing: string[];
}

/**
 * Add up a model's marks over the prompts it could make out, on the criteria it may mark. A mark on
 * a criterion judged by ear, or on a prompt not named, moves nothing. The rubric's `passScore` is
 * not read: it is a threshold over all criteria, and part of them has no mark here.
 */
export function scoreSpeechReview(
  criteria: readonly SnapshotCriterion[],
  marks: RubricMarks,
  reviewedIds: readonly string[],
): SpeechReviewScore {
  const snapshot = { criteria: criteria.filter((c) => !isByEar(c)), passScore: 0 };
  const scored = reviewedIds.map((itemId) => ({ itemId, outcome: scoreRubric(snapshot, marksOf(marks, itemId)) }));
  const points = scored.reduce((n, p) => n + p.outcome.points, 0);
  const max = scored.reduce((n, p) => n + p.outcome.max, 0);
  return {
    prompts: scored.map(({ itemId, outcome }) => ({ itemId, points: outcome.points, max: outcome.max })),
    points,
    max,
    percent: max === 0 ? null : Math.round((points / max) * 100),
    missing: scored.flatMap((p) => p.outcome.missing.map((c) => markKey(p.itemId, c))),
  };
}

/** Whether enough of the work was made out to say anything about the whole: at least half its prompts. */
export function enoughReviewed(reviewed: number, total: number): boolean {
  return reviewed > 0 && reviewed * 2 >= total;
}
