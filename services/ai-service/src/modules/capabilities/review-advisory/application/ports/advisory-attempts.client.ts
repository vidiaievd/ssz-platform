import type { DraftWriteMeta, ReviewSubjectResult } from '../../../review-draft/application/ports/review-attempts.client.js';
import type { DirectReview } from '../../../review-direct/domain/direct-review.js';
import type { SpeechReview } from '../../../speech-review/domain/speech-review.js';
import type { SpeechTaskMark } from '../../../speech-tasks/domain/speech-tasks.js';
import type { SpeechSubjectResult } from '../../../speech-review/domain/speech-subject.js';

export const ADVISORY_ATTEMPTS_CLIENT = Symbol('IAdvisoryAttemptsClient');

/**
 * One write of the advisory review onto the attempt (`attempts.ai_advisory`): the review with
 * the verdict the engine turns into a suggested rating; a failed call or work that could not
 * be asked about; or the gate's refusal. Every one settles the record, so the learner's screen
 * stops waiting — and in every case but `ready` the learner rates the work alone, as before.
 */
export type AdvisoryToWrite =
  /** A text work; `speechMarks` when it has speech tasks (plan 104, К4). */
  | ({ status: 'ready'; speechMarks?: SpeechTaskMark[] } & DirectReview)
  /** A live answer (plan 104): prompt by prompt, with its speech tasks marked. */
  | ({ status: 'ready' } & SpeechReview)
  | { status: 'failed'; errorCode: string }
  /** `availableAt` — when a spent allowance renews; null for any other refusal. */
  | { status: 'refused'; reason: string; availableAt: Date | null };

/** The attempt's side of an advisory review, in exercise-engine (plan 91, 1.8-91, step 4). */
export interface IAdvisoryAttemptsClient {
  /**
   * The subject under `review_advisory`; `skip` set when there is nothing to ask — the record
   * already settled (`ADVISORY_EXISTS`), no advisory asked for this attempt, an unsupported
   * template, the exercise gone. Null when the attempt is unknown. Throws when the engine
   * cannot answer now.
   */
  getSubject(attemptId: string): Promise<ReviewSubjectResult | null>;
  /** The same under `speech_review`: a monologue or a dialogue, its takes named by media id. */
  getSpeechSubject(attemptId: string): Promise<SpeechSubjectResult | null>;
  /**
   * `written`, or `refused` with the engine's code (already settled, a verdict it cannot read).
   * Throws when the engine cannot answer now — a 409 or 503 included, the two worth a retry.
   */
  putAdvisory(
    attemptId: string,
    advisory: AdvisoryToWrite,
    meta: DraftWriteMeta | null,
  ): Promise<{ written: true } | { written: false; code: string }>;
}
