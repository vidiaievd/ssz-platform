import type { EngineSubject } from '../../../review-draft/application/ports/review-attempts.client.js';
import type { ReadAloudSubject } from '../../../voice-review/domain/read-aloud-subject.js';
import type { PrecheckLimits } from './precheck-limits.js';

/** Work in progress as exercise-engine reads it — the same subjects it builds for the review queue. */
export type PracticeSubject = EngineSubject | ReadAloudSubject;

/**
 * A learner asks for a check of an attempt still in progress (plan 84, steps 2–3). A school's
 * learner rehearses on the school's `ai.practice`; a learner without a school on their own plan
 * (plan 91, step 1a.2).
 */
export interface PrecheckRequest {
  /** The school whose `ai.practice` pays; null — the learner's own plan. */
  schoolId: string | null;
  userId: string;
  exerciseId: string;
  attemptId: string;
  /** The course the attempt sits in; null outside one, or from an engine before plan 85. */
  courseId: string | null;
  subject: PracticeSubject;
  limits: PrecheckLimits;
}

export class PrecheckCommand {
  constructor(public readonly request: PrecheckRequest) {}
}
