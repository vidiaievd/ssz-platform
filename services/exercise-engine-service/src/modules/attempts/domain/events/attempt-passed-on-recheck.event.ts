import { randomUUID } from 'node:crypto';
import type { IDomainEvent } from '../../../../shared/domain/domain-event.interface.js';
import type { AttemptTiming } from './attempt-timing.js';

// Published as routing key: exercise.attempt.completed (plan 91, 1.8-70; OQ-135 (а)).
//
// A practice attempt brought to a pass by «Check again». The first check was the evidence —
// it went out as `AttemptScoredEvent` with its own score, and memory heard it. This one says
// only that the work is now done, so the course can close the item: no score, no atoms, no
// gaps, nothing memory could read as a recall.
export interface AttemptPassedOnRecheckPayload extends AttemptTiming {
  userId: string;
  exerciseId: string;
  score: null;
  timeSpentSeconds: number;
  completed: true;
  passed: true;
  passedOnRecheck: true;
  containerId: string | null;
  /** A disposable probe (plan 63 phase 9): learning writes no progress for one. */
  ephemeral: boolean;
  templateCode: string;
}

export class AttemptPassedOnRecheckEvent implements IDomainEvent {
  readonly eventId = randomUUID();
  readonly eventType = 'exercise.attempt.completed';
  readonly occurredAt = new Date();

  constructor(
    readonly aggregateId: string,
    readonly payload: AttemptPassedOnRecheckPayload,
  ) {}
}
