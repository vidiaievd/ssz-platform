import { Global, Module } from '@nestjs/common';
import { EVENT_PUBLISHER } from '../../shared/application/ports/event-publisher.port.js';
import { OPS_JOB_REPORTER } from '../../shared/application/ports/ops-job-reporter.port.js';
import { opsJobReporterProvider } from './ops-job-reporter.provider.js';
import { RabbitmqEventPublisher } from './rabbitmq-event-publisher.js';

@Global()
@Module({
  providers: [
    RabbitmqEventPublisher,
    {
      provide: EVENT_PUBLISHER,
      useExisting: RabbitmqEventPublisher,
    },
    opsJobReporterProvider,
  ],
  exports: [EVENT_PUBLISHER, RabbitmqEventPublisher, OPS_JOB_REPORTER],
})
export class RabbitmqModule {}
