import { randomUUID } from 'crypto';
import { OPS_EVENT_TYPES, userErasedPayload } from '@ssz/contracts';
import type { UserErasedPayload } from '@ssz/contracts';
import type { IDomainEvent } from '../domain-event.interface.js';

/**
 * `ops.user.erased` (plan 96, step 16): this service finished its share of `auth.user.deleted`.
 * The envelope's payload is the event itself, so the report's fields sit on it directly.
 */
export class UserErasedEvent implements IDomainEvent, UserErasedPayload {
  readonly eventId = randomUUID();
  readonly eventType = OPS_EVENT_TYPES.USER_ERASED;
  readonly occurredAt = new Date();
  readonly service: UserErasedPayload['service'];
  readonly userId: string;
  readonly erasedAt: string;
  readonly outcome: UserErasedPayload['outcome'];
  readonly counts: Record<string, number>;

  constructor(userId: string, counts: Record<string, number>) {
    const report = userErasedPayload('user-profile', userId, counts, this.occurredAt);
    this.service = report.service;
    this.userId = report.userId;
    this.erasedAt = report.erasedAt;
    this.outcome = report.outcome;
    this.counts = report.counts;
  }
}
