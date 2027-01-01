import type { AiFeedback } from '@ssz/contracts';
import type { ReviewSubject } from '../../../modules/ai-drafts/application/queries/get-review-subject/review-subject.js';
import type { Result } from '../../kernel/result.js';

export const AI_PRECHECK_CLIENT = Symbol('IAiPrecheckClient');

/** The school's limits on its learners' rehearsals, as sent to ai-service; null = no limit. */
export interface PrecheckLimits {
  /** Checks per (learner, exercise), ever. */
  perExercise: number | null;
  /** Credits per learner per calendar month (UTC) — the lower of the school's and the plan's. */
  perLearnerMonthlyCredits: number | null;
}

export interface AiPrecheckRequest {
  /** The school whose `ai.practice` pays; null — the learner's own plan (plan 91, step 1a.2). */
  schoolId: string | null;
  userId: string;
  exerciseId: string;
  attemptId: string;
  /**
   * The course the attempt sits in; null outside a course. ai-service names the course's
   * grammar atoms a remark may point at (plan 85, step 3a).
   */
  courseId: string | null;
  /** The work in progress beside its key — the same subject the review queue's draft reads. */
  subject: ReviewSubject;
  limits: PrecheckLimits;
}

/** What the limits leave after the request; null where there is no limit. */
export interface PrecheckRemaining {
  exercise: number | null;
  /** Six decimals. */
  learnerCredits: string | null;
  /** ≈ checks the credits left buy, at this learner's average this month. */
  learnerChecksApprox: number | null;
}

/** Why ai-service made no call, on purpose (plan 84, steps 2–3). */
export type AiPrecheckRefusal =
  | 'unaskable'
  | 'exercise_limit'
  | 'learner_limit'
  | 'pool_empty'
  | 'not_available'
  | 'template_not_supported';

/** ai-service `POST /api/v1/internal/precheck` — every outcome is its 200. */
export type AiPrecheckOutcome =
  | { status: 'ok'; feedback: AiFeedback; aiCallIds: string[]; remaining: PrecheckRemaining | null }
  | {
      status: 'refused';
      reason: AiPrecheckRefusal;
      detail: string | null;
      /** On `pool_empty`, when ai-service knew it: when the payer's allowance renews, ISO (plan 96, step 5). */
      periodEnd?: string;
      remaining: PrecheckRemaining | null;
    }
  | { status: 'failed'; errorCode: string; aiCallIds: string[]; remaining: PrecheckRemaining | null };

/** A learner's take of one sentence of a reading, or of a dictionary word, heard on its own (plan 86, step 6g; plan 106, К3). */
export interface AiSentenceCheckRequest {
  /** The school whose `ai.practice` pays; null — the learner's own plan. */
  schoolId: string | null;
  userId: string;
  /** The reading's exercise, for the ledger; absent for a dictionary word, which sits in none. */
  exerciseId?: string;
  language: string;
  /** The language the sounds are explained in; null — ai-service picks the school's, else English. */
  explanationLanguage: string | null;
  sentence: string;
  recordingAssetId: string;
  /** The attempt: ai-service remembers there which misses it has already explained, so a repeat is not paid for twice (plan 91, W9). */
  explainMemoryId?: string;
  /** False — measured only, no model asked to explain the weak sounds; absent — explained. */
  explain?: boolean;
  /**
   * A dictionary word's take (plan 106, К3): a surface of its own, counted against the learner's
   * credits of the month at the school; null inside — the school sets no ceiling.
   */
  wordCheck?: { perLearnerMonthlyCredits: number | null };
}

/** The take's loudness in `stepMs` frames, 0..1, on the axis of the whole recording (plan 91, 1.8-107). */
export interface AiTakeEnvelope {
  stepMs: number;
  levels: number[];
}

/** ai-service `POST /api/v1/internal/sentence-checks` — every outcome is its 200. */
export type AiSentenceCheckOutcome =
  | { status: 'ok'; feedback: AiFeedback; envelope?: AiTakeEnvelope | null; aiCallIds: string[] }
  | {
      status: 'refused';
      /**
       * `no_speech` (plan 95, step 13a): no voice in the take once its silence is cut — Azure not asked.
       * `learner_limit`: a dictionary word's take only — the learner's month at the school is spent.
       */
      reason: 'language_not_supported' | 'attempt_limit' | 'learner_limit' | 'pool_empty' | 'not_available' | 'no_speech';
      retryAfterMs: number | null;
      /** On `pool_empty`, when ai-service knew it, and on `learner_limit`: when the allowance renews, ISO (plan 96, step 5). */
      periodEnd?: string;
    }
  | { status: 'failed'; errorCode: string; aiCallIds: string[] };

export class AiPrecheckClientError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AiPrecheckClientError';
  }
}

/** A rehearsal before hand-in, asked of ai-service while the learner waits (plan 84, step 5). */
export interface IAiPrecheckClient {
  precheck(request: AiPrecheckRequest): Promise<Result<AiPrecheckOutcome, AiPrecheckClientError>>;
  /** One sentence of a reading, heard outside the rehearsal's limits (plan 86, step 6g). */
  sentenceCheck(request: AiSentenceCheckRequest): Promise<Result<AiSentenceCheckOutcome, AiPrecheckClientError>>;
}
