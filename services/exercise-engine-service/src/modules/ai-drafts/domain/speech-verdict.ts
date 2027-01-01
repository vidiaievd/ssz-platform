import { enoughReviewed, isByEar, markKey, readSpeakingSnapshot, scoreSpeechReview } from '@ssz/shared-kernel/read-aloud';
import type { RubricMarks, RubricSnapshot } from '@ssz/shared-kernel/writing-task';
import {
  suggestedRatingOf,
  type AiAdvisory,
  type SpeechPromptReview,
  type SpeechWord,
} from '../../attempts/domain/ai-advisory.js';
import type { AttemptSpeechTask, SpeechMark } from '../../attempts/domain/speech-task.js';
import { Result } from '../../../shared/kernel/result.js';
import type { AiDraftMark, AiDraftRemark } from './entities/attempt-ai-draft.entity.js';

/** What came of one prompt: reviewed, or nobody could make the speech out (Р4). */
export interface ProposedSpeechPrompt {
  itemId: string;
  status: 'reviewed' | 'unclear';
  words: SpeechWord[];
  /** One per criterion of the words; not read on an `unclear` prompt. */
  marks: AiDraftMark[];
}

/** ai-service's review of a live answer, before the engine rules on it. */
export interface ProposedSpeechReview {
  /** Null when no prompt was made out, so no model was asked. `returned` — the work is not on the task. */
  outcome: 'approved' | 'returned' | null;
  prompts: ProposedSpeechPrompt[];
  items: AiDraftRemark[];
  speechMarks: SpeechMark[];
}

export type SpeechRuling = Pick<
  AiAdvisory,
  'outcome' | 'score' | 'suggestedRating' | 'items' | 'speech' | 'speechMarks'
>;

/**
 * A model's review of a live answer as the attempt keeps it (plan 104, §3 step 6).
 *
 * Held to the rules of §7 whatever was sent:
 * - a prompt not made out has no marks, no remarks and no task mark — it is neither a zero nor a «no»;
 * - a mark on a criterion judged by ear, and a remark on pronunciation, are dropped: the model
 *   read a transcript;
 * - a task is marked only if the attempt's own snapshot has it with criteria, and a task of the
 *   whole work only when every prompt was made out;
 * - the task marks and the rubric marks never move each other.
 *
 * The rating is suggested when at least half the prompts were reviewed: `returned` → AGAIN, else
 * by the share of the points the model could give (Р7) — the rubric's own `passScore` covers
 * criteria nobody marked here. Fails with what is missing: a prompt nothing was said about, a
 * criterion without its mark, a reviewed work without a verdict.
 */
export function ruleOnSpeech(
  recordedIds: readonly string[],
  rubricSnapshot: RubricSnapshot | null,
  tasks: readonly AttemptSpeechTask[],
  proposed: ProposedSpeechReview,
): Result<SpeechRuling, string[]> {
  const byId = new Map(proposed.prompts.map((p) => [p.itemId, p]));
  const unsaid = recordedIds.filter((id) => !byId.has(id));
  if (recordedIds.length === 0 || unsaid.length > 0) return Result.fail(unsaid);

  const reviewedIds = recordedIds.filter((id) => byId.get(id)!.status === 'reviewed');
  const reviewed = new Set(reviewedIds);

  const criteria = readSpeakingSnapshot(rubricSnapshot)?.criteria ?? [];
  const byWords = new Set(criteria.filter((c) => !isByEar(c)).map((c) => c.id));
  const marksOfPrompt = (id: string) => byId.get(id)!.marks.filter((m) => byWords.has(m.criterionId));
  const flat: RubricMarks = Object.fromEntries(
    reviewedIds.flatMap((id) => marksOfPrompt(id).map((m) => [markKey(id, m.criterionId), m.mark])),
  );
  const score = scoreSpeechReview(criteria, flat, reviewedIds);
  if (score.missing.length > 0) return Result.fail(score.missing);
  if (reviewedIds.length > 0 && proposed.outcome === null) return Result.fail(['outcome']);

  const pointsOf = new Map(score.prompts.map((p) => [p.itemId, p]));
  const prompts = recordedIds.map((itemId): SpeechPromptReview => {
    const { words } = byId.get(itemId)!;
    const points = pointsOf.get(itemId);
    return points
      ? { itemId, status: 'reviewed', words, marks: marksOfPrompt(itemId), points: points.points, max: points.max }
      : { itemId, status: 'unclear', words, marks: [], points: null, max: null };
  });

  const outcome = enoughReviewed(reviewedIds.length, recordedIds.length) ? proposed.outcome : null;
  return Result.ok({
    outcome,
    score: outcome === null ? null : score.percent,
    suggestedRating: ratingOf(outcome, score.percent),
    items: proposed.items.filter((r) => reviewed.has(r.itemId) && r.aspect !== 'pronunciation'),
    speech: {
      points: score.points,
      max: score.max,
      criteria: criteria.map(({ id, name, weight, studentVisible }) => ({
        id,
        name,
        weight,
        studentVisible,
        marked: byWords.has(id),
      })),
      prompts,
    },
    speechMarks: marksOnTasks(tasks, proposed.speechMarks, (itemKey) =>
      itemKey === null ? reviewedIds.length === recordedIds.length : reviewed.has(itemKey),
    ),
  });
}

function ratingOf(outcome: SpeechRuling['outcome'], percent: number | null): SpeechRuling['suggestedRating'] {
  if (outcome === null) return null;
  if (outcome === 'returned') return suggestedRatingOf('returned', 0);
  // Nothing was marked — a rubric by ear alone: remarks, and no opinion on the whole.
  return percent === null ? null : suggestedRatingOf('approved', percent);
}

/**
 * The attempt's own tasks with criteria, in its order, each with the mark sent for it; one without
 * stays unmarked. `readable` — whether the piece a task belongs to was there to be judged.
 */
export function marksOnTasks(
  tasks: readonly AttemptSpeechTask[],
  sent: readonly SpeechMark[],
  readable: (itemKey: string | null) => boolean = () => true,
): SpeechMark[] {
  return tasks.flatMap(({ itemKey, taskKey, criteria }) => {
    if (criteria === null || !readable(itemKey)) return [];
    const mark = sent.find((m) => m.taskKey === taskKey && m.itemKey === itemKey);
    return mark ? [{ itemKey, taskKey, result: mark.result, reason: mark.reason }] : [];
  });
}
