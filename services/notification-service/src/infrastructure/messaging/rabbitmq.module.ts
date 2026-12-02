import { Global, Module } from '@nestjs/common';
import { EVENT_PUBLISHER, RabbitmqEventPublisher } from './rabbitmq-event-publisher.js';
import { RabbitmqConsumerService } from './rabbitmq-consumer.service.js';
import { OPS_JOB_REPORTER, opsJobReporterProvider } from './ops-job-reporter.js';

@Global()
@Module({
  providers: [
    RabbitmqEventPublisher,
    RabbitmqConsumerService,
    { provide: EVENT_PUBLISHER, useExisting: RabbitmqEventPublisher },
    opsJobReporterProvider,
  ],
  exports: [EVENT_PUBLISHER, RabbitmqConsumerService, OPS_JOB_REPORTER],
})
export class RabbitmqModule {}
