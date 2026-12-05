import type { AiDraftMark, AiDraftRemark } from '../../ai-drafts/domain/entities/attempt-ai-draft.entity.js';
import type { SelfRating } from './entities/attempt.entity.js';

/**
 * A model's advisory review of work nobody reviews (plan 91, 1.8-91).
 *
 * A learner without a school whose plan has `ai.review_advisory` hands in free-form work; the
 * attempt closes as `NO_REVIEWER` at once (progress counted, as before) and a model reads it
 * afterwards. Its verdict counts for nothing by itself: it becomes a suggested rating beside
 * the learner's three buttons, and the learner's own choice is what reaches memory — with
 * the suggestion travelling beside it (`aiSuggestion`) so learning can hold the confirmed
 * rating to the model's scale and analytics can count agreement.
 *
 * - `pending` — asked for at hand-in, ai-service has not written yet ("AI is reading").
 * - `ready` — the review is there with its suggestion.
 * - `failed` — no review could be made (a failed call, an unaskable answer, an unreadable verdict).
 * - `refused` — the gate refused (credits spent, AI switched off for the payer).
 *
 * Whatever the status, the learner may rate the work alone at any moment.
 */
export type AiAdvisoryStatus = 'pending' | 'ready' | 'failed' | 'refused';

export interface AiAdvisory {
  status: AiAdvisoryStatus;
  requestedAt: Date;
  /** When ai-service's write settled it; null while pending. */
  settledAt: Date | null;
  /** The model's verdict over the whole work (an essay's — from its rubric marks); `ready` only. */
  outcome: 'approved' | 'returned' | null;
  /** 0–100, computed as a model's verdict would be (machine-closed items count, Q4-C); `ready` only. */
  score: number | null;
  /** What the learner's screen highlights; `ready` only. */
  suggestedRating: SelfRating | null;
  /** The model's summary, written to the learner. */
  summary: string | null;
  items: AiDraftRemark[];
  /** An essay with a rubric: the model's mark per criterion. */
  marks: AiDraftMark[] | null;
  /** `failed`: the error; `refused`: the gate's reason. */
  errorCode: string | null;
  aiCallId: string | null;
  providerId: string | null;
  modelId: string | null;
  promptVersion: string | null;
}

/** What ai-service's write settles the record with — everything but the times and the request. */
export type AiAdvisorySettlement = Omit<AiAdvisory, 'requestedAt' | 'settledAt'> & {
  status: Exclude<AiAdvisoryStatus, 'pending'>;
};

/**
 * The bar between GOOD and HARD for approved work. Above the exercise's usual pass mark (70):
 * a model approving most of the work is not yet the confident recall GOOD stands for, and the
 * learner can always choose GOOD themselves — the suggestion only highlights a button.
 */
export const ADVISORY_GOOD_SCORE = 80;

/**
 * How long the learner's screen says "AI is reading" before it gives up on the review. A
 * write ai-service lost after its retry leaves the record pending for good; past this the
 * reads show it as unavailable. A write arriving later still settles it.
 */
export const ADVISORY_WAIT_MS = 10 * 60 * 1000;

/**
 * The model's verdict as a rating (decided 05.12): approved at or above the bar → GOOD, approved
 * below it → HARD, returned → AGAIN. AGAIN is only ever suggested — the screen highlights it but
 * never preselects it, so a lapse is always the learner's own choice.
 */
export function suggestedRatingOf(outcome: 'approved' | 'returned', score: number): SelfRating {
  if (outcome === 'returned') return 'AGAIN';
  return score >= ADVISORY_GOOD_SCORE ? 'GOOD' : 'HARD';
}

/** The record as a learner reads it: still reading, ready, or not coming. */
export type AdvisoryViewStatus = 'pending' | 'ready' | 'unavailable';

export interface AdvisoryView {
  status: AdvisoryViewStatus;
  suggestedRating: SelfRating | null;
  /** The model's summary; null unless ready. */
  comment: string | null;
  remarks: AiDraftRemark[];
  marks: AiDraftMark[] | null;
}

/** Null when no advisory was asked for the attempt. */
export function advisoryView(advisory: AiAdvisory | null, now: Date = new Date()): AdvisoryView | null {
  if (advisory === null) return null;
  if (advisory.status === 'ready') {
    return {
      status: 'ready',
      suggestedRating: advisory.suggestedRating,
      comment: advisory.summary,
      remarks: advisory.items,
      marks: advisory.marks,
    };
  }
  const waiting = advisory.status === 'pending' && now.getTime() - advisory.requestedAt.getTime() < ADVISORY_WAIT_MS;
  return { status: waiting ? 'pending' : 'unavailable', suggestedRating: null, comment: null, remarks: [], marks: null };
}

const STATUSES: readonly AiAdvisoryStatus[] = ['pending', 'ready', 'failed', 'refused'];
const RATINGS: readonly SelfRating[] = ['GOOD', 'HARD', 'AGAIN'];

/** The column as the entity wrote it; dates come back from JSON as strings. Anything unreadable → null. */
export function readAiAdvisory(value: unknown): AiAdvisory | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!STATUSES.includes(v['status'] as AiAdvisoryStatus)) return null;
  const requestedAt = dateOf(v['requestedAt']);
  if (requestedAt === null) return null;
  const outcome = v['outcome'] === 'approved' || v['outcome'] === 'returned' ? v['outcome'] : null;
  const rating = RATINGS.includes(v['suggestedRating'] as SelfRating) ? (v['suggestedRating'] as SelfRating) : null;
  return {
    status: v['status'] as AiAdvisoryStatus,
    requestedAt,
    settledAt: dateOf(v['settledAt']),
    outcome,
    score: typeof v['score'] === 'number' ? v['score'] : null,
    suggestedRating: rating,
    summary: typeof v['summary'] === 'string' ? v['summary'] : null,
    items: Array.isArray(v['items']) ? (v['items'] as AiDraftRemark[]) : [],
    marks: Array.isArray(v['marks']) ? (v['marks'] as AiDraftMark[]) : null,
    errorCode: stringOrNull(v['errorCode']),
    aiCallId: stringOrNull(v['aiCallId']),
    providerId: stringOrNull(v['providerId']),
    modelId: stringOrNull(v['modelId']),
    promptVersion: stringOrNull(v['promptVersion']),
  };
}

function dateOf(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
