import type { AiDraftCapability } from '../../../domain/entities/attempt-ai-draft.entity.js';

/**
 * The capabilities a subject is read for: those that leave a draft, and `review_advisory`
 * (plan 91, 1.8-91), whose review lands on the attempt's advisory record instead.
 */
export type SubjectCapability = AiDraftCapability | 'review_advisory';

export const SUBJECT_CAPABILITIES: readonly SubjectCapability[] = [
  'review_draft',
  'review_direct',
  'voice_review',
  'review_advisory',
];

export class GetReviewSubjectQuery {
  constructor(
    readonly attemptId: string,
    readonly capability: SubjectCapability,
  ) {}
}
