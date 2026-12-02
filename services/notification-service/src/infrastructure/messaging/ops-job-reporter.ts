import { Logger, type Provider } from '@nestjs/common';
import { OpsJobReporter, type OpsJobRun } from '@ssz/contracts';
import { EVENT_PUBLISHER, type IEventPublisher } from './rabbitmq-event-publisher.js';

/**
 * Reports a job's run to operations-service (`ops.job.reported` on `notification.events`, plan 96,
 * step 17). Never throws and holds back quiet runs to one an hour — the contract's `OpsJobReporter`.
 */
export interface IOpsJobReporter {
  report(job: string, run: OpsJobRun): Promise<boolean>;
}

export const OPS_JOB_REPORTER = Symbol('OPS_JOB_REPORTER');

export const opsJobReporterProvider: Provider = {
  provide: OPS_JOB_REPORTER,
  inject: [EVENT_PUBLISHER],
  useFactory: (events: IEventPublisher) => {
    const logger = new Logger('OpsJobReporter');
    return new OpsJobReporter(
      'notification',
      (eventType, payload) => events.publish(eventType, payload),
      (message) => logger.error(message),
    );
  },
};
