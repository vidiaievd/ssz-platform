import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EXCHANGES } from '@ssz/contracts';
import { OUTBOX_RELAY_OPTIONS, OUTBOX_STORE, OutboxRelayService, type OutboxRelayOptions } from '@ssz/messaging';
import type { AppConfig } from '../../config/configuration.js';
import { OPS_JOB_REPORTER, OPS_REPORTS } from '../../shared/application/ports/ops-reports.js';
import { PROCESSED_EVENTS } from '../../shared/application/ports/processed-events.js';
import { OutboxOpsReports, opsJobReporterProvider } from './outbox-ops-reports.js';
import { PrismaOutboxStore } from './prisma-outbox.store.js';
import { PrismaProcessedEvents } from './prisma-processed-events.js';

/**
 * The outbox relay — it declares `subscription.events` itself, nobody else publishes
 * there — the processed-events ledger the consumers share, and the reports to operations-service.
 */
@Global()
@Module({
  providers: [
    PrismaOutboxStore,
    { provide: OUTBOX_STORE, useExisting: PrismaOutboxStore },
    {
      provide: OUTBOX_RELAY_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>): OutboxRelayOptions => ({
        rabbitmqUrl: config.get<AppConfig['rabbitmq']>('rabbitmq')?.url ?? '',
        pollIntervalMs: 1_000,
        batchSize: 50,
        maxAttempts: 5,
        exchanges: [EXCHANGES.SUBSCRIPTION!],
      }),
    },
    OutboxRelayService,
    { provide: PROCESSED_EVENTS, useClass: PrismaProcessedEvents },
    OutboxOpsReports,
    { provide: OPS_REPORTS, useExisting: OutboxOpsReports },
    opsJobReporterProvider,
  ],
  exports: [PROCESSED_EVENTS, OPS_REPORTS, OPS_JOB_REPORTER],
})
export class MessagingModule {}
