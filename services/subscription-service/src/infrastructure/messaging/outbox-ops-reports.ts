import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EXCHANGES, OPS_EVENT_TYPES, type BaseEvent, type UserErasedPayload } from '@ssz/contracts';
import type { IOpsReports } from '../../shared/application/ports/ops-reports.js';
import { PrismaOutboxStore } from './prisma-outbox.store.js';

/** `IOpsReports` through the outbox, in the envelope subscription's other events use. */
@Injectable()
export class OutboxOpsReports implements IOpsReports {
  constructor(private readonly outbox: PrismaOutboxStore) {}

  async userErased(report: UserErasedPayload): Promise<void> {
    await this.write(OPS_EVENT_TYPES.USER_ERASED, report);
  }

  private async write<T>(eventType: string, payload: T): Promise<void> {
    const occurredAt = new Date();
    const event: BaseEvent<T> = {
      eventId: randomUUID(),
      eventType,
      eventVersion: '1.0',
      occurredAt: occurredAt.toISOString(),
      source: 'subscription-service',
      payload,
    };
    await this.outbox.insertPending({
      id: randomUUID(),
      eventId: event.eventId,
      eventType,
      exchange: EXCHANGES.SUBSCRIPTION!,
      routingKey: eventType,
      payload: JSON.stringify(event),
      correlationId: null,
      occurredAt,
    });
  }
}
