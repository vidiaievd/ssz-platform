import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type Provider } from '@nestjs/common';
import {
  EXCHANGES,
  OPS_EVENT_TYPES,
  OpsJobReporter,
  type BaseEvent,
  type UserErasedPayload,
} from '@ssz/contracts';
import { OPS_JOB_REPORTER, type IOpsReports } from '../../shared/application/ports/ops-reports.js';
import { PrismaOutboxStore } from './prisma-outbox.store.js';

/** `IOpsReports` through the outbox, in the envelope subscription's other events use. */
@Injectable()
export class OutboxOpsReports implements IOpsReports {
  constructor(private readonly outbox: PrismaOutboxStore) {}

  async userErased(report: UserErasedPayload): Promise<void> {
    await this.write(OPS_EVENT_TYPES.USER_ERASED, report);
  }

  async write<T>(eventType: string, payload: T): Promise<void> {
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

/** The job reporter (plan 96, step 17) over the same outbox writer. */
export const opsJobReporterProvider: Provider = {
  provide: OPS_JOB_REPORTER,
  inject: [OutboxOpsReports],
  useFactory: (outbox: OutboxOpsReports) => {
    const logger = new Logger('OpsJobReporter');
    return new OpsJobReporter(
      'subscription',
      (eventType, payload) => outbox.write(eventType, payload),
      (message) => logger.error(message),
    );
  },
};
