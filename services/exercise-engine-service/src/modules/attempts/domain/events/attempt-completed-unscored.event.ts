import { randomUUID } from 'node:crypto';
import type { Focus, Skill } from '@ssz/contracts';
import type { IDomainEvent } from '../../../../shared/domain/domain-event.interface.js';
import type { AttemptTiming } from './attempt-timing.js';

// Payload matches Learning Service ExerciseAttemptedConsumer contract exactly.
// Published as routing key: exercise.attempt.completed with score=null, completed=false.
//
// Named for what it is rather than what raises it: an attempt that finished
// without a score. The review side of the same moment is announced separately by
// AttemptRoutedForReviewEvent, whose payload is free to change; this one's is frozen.
export interface AttemptCompletedUnscoredPayload extends AttemptTiming {
  userId: string;
  exerciseId: string;
  score: null;
  timeSpentSeconds: number;
  completed: false;
  // The axes, as on the scored event (plan 55 §3.6). Carried on this one too because a
  // free-form attempt is exactly the kind the profile most wants: writing handed to a
  // teacher is the strongest evidence the platform collects, and it arrives here first.
  skills: Skill[];
  focus: Focus[];
  containerId: string | null;
  /**
   * The task was a disposable probe (plan 63 phase 9).
   *
   * The consumer keeps the evidence about the atoms and writes nothing keyed by the
   * exercise: the id names a row that is meant to be gone tomorrow.
   */
  ephemeral: boolean;
  /**
   * The template, added for plan 91 (1.8-68): learning introduces no exercise card on a
   * hand-in of a template graded piece by piece — the verdict introduces the gap cards.
   */
  templateCode: string;
  /**
   * The work closed with nobody to review it (`NO_REVIEWER`, plan 91, 1.8-71): no verdict
   * will follow, so learning counts the hand-in as done rather than as waiting.
   * `false` = routed to a reviewer.
   */
  noReviewer: boolean;
}

export class AttemptCompletedUnscoredEvent implements IDomainEvent {
  readonly eventId = randomUUID();
  readonly eventType = 'exercise.attempt.completed';
  readonly occurredAt = new Date();

  constructor(
    readonly aggregateId: string,
    readonly payload: AttemptCompletedUnscoredPayload,
  ) {}
}
