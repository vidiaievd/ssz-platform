import { Logger, type Provider } from '@nestjs/common';
import { OpsJobReporter } from '@ssz/contracts';
import { OPS_JOB_REPORTER } from '../../shared/application/ports/ops-job-reporter.port.js';
import {
  SCHEDULING_EVENT_PUBLISHER,
  type ISchedulingEventPublisher,
} from './scheduling-event-publisher.service.js';

/** The job reporter through scheduling's outbox; relayed to `scheduling.events`. */
export const opsJobReporterProvider: Provider = {
  provide: OPS_JOB_REPORTER,
  inject: [SCHEDULING_EVENT_PUBLISHER],
  useFactory: (events: ISchedulingEventPublisher) => {
    const logger = new Logger('OpsJobReporter');
    return new OpsJobReporter(
      'scheduling',
      (eventType, payload) => events.publish(eventType, payload),
      (message) => logger.error(message),
    );
  },
};
