import type { AiDraftCapability } from '../../../domain/entities/attempt-ai-draft.entity.js';

/**
 * The capabilities whose review lands on the attempt's advisory record instead of a draft:
 * `review_advisory` over text (plan 91, 1.8-91), `speech_review` over a live answer (plan 104).
 */
export type AdvisoryCapability = 'review_advisory' | 'speech_review';

/** The capabilities a subject is read for. */
export type SubjectCapability = AiDraftCapability | AdvisoryCapability;

export const SUBJECT_CAPABILITIES: readonly SubjectCapability[] = [
  'review_draft',
  'review_direct',
  'voice_review',
  'review_advisory',
  'speech_review',
];

export class GetReviewSubjectQuery {
  constructor(
    readonly attemptId: string,
    readonly capability: SubjectCapability,
  ) {}
}
