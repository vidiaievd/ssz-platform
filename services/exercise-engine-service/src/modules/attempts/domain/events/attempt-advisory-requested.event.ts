import { randomUUID } from 'node:crypto';
import type { IDomainEvent } from '../../../../shared/domain/domain-event.interface.js';

/**
 * A learner without a school handed in free-form work their plan lets a model read in
 * advisory mode (plan 91, 1.8-91). The attempt is already closed as `NO_REVIEWER`; ai-service
 * reads it and writes the review back (`PUT internal/attempts/:id/ai-advisory`). Shape:
 * `ExerciseAttemptAdvisoryRequestedPayload` of `@ssz/contracts`.
 */
export interface AttemptAdvisoryRequestedPayload {
  attemptId: string;
  userId: string;
  exerciseId: string;
  templateCode: string;
  /** ISO 8601 — when the work was handed in. */
  submittedAt: string;
}

export class AttemptAdvisoryRequestedEvent implements IDomainEvent {
  readonly eventId = randomUUID();
  readonly eventType = 'exercise.attempt.advisory_requested';
  readonly occurredAt = new Date();

  constructor(
    readonly aggregateId: string,
    readonly payload: AttemptAdvisoryRequestedPayload,
  ) {}
}
