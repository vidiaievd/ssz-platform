import { randomUUID } from 'node:crypto';
import { Logger, type Provider } from '@nestjs/common';
import { EXCHANGES, OpsJobReporter, type BaseEvent } from '@ssz/contracts';
import { OPS_JOB_REPORTER } from '../../shared/application/ports/ops-job-reporter.port.js';
import { PrismaOutboxStore } from './prisma-outbox.store.js';

/** The job reporter through the outbox, in organization's envelope; relayed to `organization.events`. */
export const opsJobReporterProvider: Provider = {
  provide: OPS_JOB_REPORTER,
  inject: [PrismaOutboxStore],
  useFactory: (outbox: PrismaOutboxStore) => {
    const logger = new Logger('OpsJobReporter');
    return new OpsJobReporter(
      'organization',
      async (eventType, payload) => {
        const occurredAt = new Date();
        const event: BaseEvent<typeof payload> = {
          eventId: randomUUID(),
          eventType,
          eventVersion: '1.0',
          occurredAt: occurredAt.toISOString(),
          source: 'organization-service',
          payload,
        };
        await outbox.insertPending({
          id: randomUUID(),
          eventId: event.eventId,
          eventType,
          exchange: EXCHANGES.ORGANIZATION!,
          routingKey: eventType,
          payload: JSON.stringify(event),
          correlationId: null,
          occurredAt,
        });
      },
      (message) => logger.error(message),
    );
  },
};
