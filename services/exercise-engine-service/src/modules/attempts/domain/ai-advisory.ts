import type { AiDraftMark, AiDraftRemark } from '../../ai-drafts/domain/entities/attempt-ai-draft.entity.js';
import type { SelfRating } from './entities/attempt.entity.js';
import { SPEECH_TASK_RESULTS, type SpeechMark } from './speech-task.js';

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

/** One word of a live answer, as two recognizers heard it (plan 104, Р5). */
export interface SpeechWord {
  text: string;
  /** Both heard it. A word they differ on carries no remark, and the screen marks it unsure. */
  agreed: boolean;
  /** What the other recognizer heard in its place; null when they agreed or it heard nothing. */
  other: string | null;
}

/** What came of one prompt of a live answer. */
export interface SpeechPromptReview {
  itemId: string;
  /** `unclear` — the speech could not be made out: no marks, no remarks, and not a zero (Р4). */
  status: 'reviewed' | 'unclear';
  words: SpeechWord[];
  marks: AiDraftMark[];
  /** Rubric points over the criteria the model marks; null when `unclear`. */
  points: number | null;
  max: number | null;
}

/** The part of the review only a live answer has (plan 104). */
export interface SpeechReview {
  /** Over the prompts reviewed. */
  points: number;
  max: number;
  /** The rubric as it stood; `marked: false` — judged by ear, so the model leaves it alone (Р8). */
  criteria: Array<{ id: string; name: string; weight: 1 | 2; studentVisible: boolean; marked: boolean }>;
  /** Every prompt recorded in this try, in the exercise's order. */
  prompts: SpeechPromptReview[];
}

/** A remark of the advisory review, with the learner's word on it. */
export interface AdvisoryRemark extends AiDraftRemark {
  /**
   * When the learner withdrew it — «I said something else», «not my mistake» (plan 104, Р11), ISO 8601.
   * Its rule then goes to no card. Settable until the work is rated: the rules leave with the rating.
   */
  disputedAt?: string | null;
}

/** What the learner can disagree with: a remark, or the mark on a speech task. */
export type AdvisoryRow = 'remark' | 'speech_mark';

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
  items: AdvisoryRemark[];
  /** An essay with a rubric: the model's mark per criterion. */
  marks: AiDraftMark[] | null;
  /** A live answer: what was heard and marked, prompt by prompt; null on a text work. */
  speech: SpeechReview | null;
  /** Speech tasks marked «done / half done / not done» (plan 104, Р2), apart from the marks. */
  speechMarks: SpeechMark[];
  /** `refused` for a spent monthly pool: when reviews come back; null when unknown or not that. */
  availableAt: Date | null;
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
  /** Addressed by position when the learner disputes one: a settled record never reorders. */
  remarks: Array<AiDraftRemark & { disputed: boolean }>;
  marks: AiDraftMark[] | null;
  /** A live answer (plan 104); null on a text work and unless ready. */
  speech: SpeechReviewView | null;
  /** Addressed by position, as the remarks are. */
  speechMarks: Array<Omit<SpeechMark, 'disputedAt'> & { disputed: boolean }>;
  /** `unavailable` because the month's reviews are spent: ISO 8601, when they come back. */
  availableAt: string | null;
}

/** `SpeechReview` for the learner: without the rubric lines the author hid, and their marks. */
export interface SpeechReviewView {
  points: number;
  max: number;
  criteria: Array<{ id: string; name: string; weight: 1 | 2; marked: boolean }>;
  prompts: SpeechPromptReview[];
}

function speechView(speech: SpeechReview | null): SpeechReviewView | null {
  if (speech === null) return null;
  const shown = speech.criteria.filter((c) => c.studentVisible);
  const ids = new Set(shown.map((c) => c.id));
  return {
    points: speech.points,
    max: speech.max,
    criteria: shown.map(({ id, name, weight, marked }) => ({ id, name, weight, marked })),
    prompts: speech.prompts.map((p) => ({ ...p, marks: p.marks.filter((m) => ids.has(m.criterionId)) })),
  };
}

function withDisputed<T extends { disputedAt?: string | null }>({
  disputedAt,
  ...row
}: T): Omit<T, 'disputedAt'> & { disputed: boolean } {
  return { ...row, disputed: Boolean(disputedAt) };
}

/** Null when no advisory was asked for the attempt. */
export function advisoryView(advisory: AiAdvisory | null, now: Date = new Date()): AdvisoryView | null {
  if (advisory === null) return null;
  if (advisory.status === 'ready') {
    return {
      status: 'ready',
      suggestedRating: advisory.suggestedRating,
      comment: advisory.summary,
      remarks: advisory.items.map(withDisputed),
      marks: advisory.marks,
      speech: speechView(advisory.speech),
      speechMarks: advisory.speechMarks.map(withDisputed),
      availableAt: null,
    };
  }
  const waiting = advisory.status === 'pending' && now.getTime() - advisory.requestedAt.getTime() < ADVISORY_WAIT_MS;
  return {
    status: waiting ? 'pending' : 'unavailable',
    suggestedRating: null,
    comment: null,
    remarks: [],
    marks: null,
    speech: null,
    speechMarks: [],
    availableAt: advisory.availableAt?.toISOString() ?? null,
  };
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
    items: Array.isArray(v['items']) ? (v['items'] as AdvisoryRemark[]) : [],
    marks: Array.isArray(v['marks']) ? (v['marks'] as AiDraftMark[]) : null,
    speech: readSpeech(v['speech']),
    speechMarks: Array.isArray(v['speechMarks'])
      ? (v['speechMarks'] as SpeechMark[]).filter((m) => SPEECH_TASK_RESULTS.includes(m?.result))
      : [],
    availableAt: dateOf(v['availableAt']),
    errorCode: stringOrNull(v['errorCode']),
    aiCallId: stringOrNull(v['aiCallId']),
    providerId: stringOrNull(v['providerId']),
    modelId: stringOrNull(v['modelId']),
    promptVersion: stringOrNull(v['promptVersion']),
  };
}

/** Written whole by the settling write or not at all; a record from before plan 104 has none. */
function readSpeech(value: unknown): SpeechReview | null {
  if (typeof value !== 'object' || value === null) return null;
  const { criteria, prompts } = value as Partial<SpeechReview>;
  return Array.isArray(criteria) && Array.isArray(prompts) ? (value as SpeechReview) : null;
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
