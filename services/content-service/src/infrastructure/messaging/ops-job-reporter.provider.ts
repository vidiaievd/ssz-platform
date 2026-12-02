import { Logger, type Provider } from '@nestjs/common';
import { OpsJobReporter } from '@ssz/contracts';
import {
  CONTENT_EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../shared/application/ports/event-publisher.port.js';
import { OPS_JOB_REPORTER } from '../../shared/application/ports/ops-job-reporter.port.js';

/** The job reporter through content's outbox publisher; relayed to `content.events`. */
export const opsJobReporterProvider: Provider = {
  provide: OPS_JOB_REPORTER,
  inject: [CONTENT_EVENT_PUBLISHER],
  useFactory: (events: IEventPublisher) => {
    const logger = new Logger('OpsJobReporter');
    return new OpsJobReporter(
      'content',
      (eventType, payload) => events.publish(eventType, payload),
      (message) => logger.error(message),
    );
  },
};
