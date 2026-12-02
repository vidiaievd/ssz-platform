import { randomUUID } from 'node:crypto';
import { Global, Logger, Module } from '@nestjs/common';
import { EXCHANGES, OpsJobReporter, type BaseEvent } from '@ssz/contracts';
import { OPS_JOB_REPORTER } from '../../shared/application/ports/ops-job-reporter.port.js';
import { PrismaService } from '../database/prisma.service.js';

/**
 * The job reporter (plan 96, step 17): an outbox row on `ai.events` in ai-service's envelope, relayed by
 * the ledger module's relay. Global, so every module's timer can report without importing the ledger.
 */
@Global()
@Module({
  providers: [
    {
      provide: OPS_JOB_REPORTER,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => {
        const logger = new Logger('OpsJobReporter');
        return new OpsJobReporter(
          'ai',
          async (eventType, payload) => {
            const occurredAt = new Date();
            const event: BaseEvent<typeof payload> = {
              eventId: randomUUID(),
              eventType,
              eventVersion: '1.0',
              occurredAt: occurredAt.toISOString(),
              source: 'ai-service',
              payload,
            };
            await prisma.outbox.create({
              data: {
                id: randomUUID(),
                eventId: event.eventId,
                eventType,
                exchange: EXCHANGES.AI!,
                routingKey: eventType,
                payload: JSON.stringify(event),
                correlationId: null,
                occurredAt,
              },
            });
          },
          (message) => logger.error(message),
        );
      },
    },
  ],
  exports: [OPS_JOB_REPORTER],
})
export class OpsReportsModule {}
