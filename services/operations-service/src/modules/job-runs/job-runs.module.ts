import { Logger, Module } from '@nestjs/common';
import { CommandBus, CqrsModule } from '@nestjs/cqrs';
import { OpsJobReporter } from '@ssz/contracts';
import { RecordJobRunCommand } from './application/commands/record-job-run.command.js';
import { RecordJobRunHandler } from './application/commands/record-job-run.handler.js';
import { ListJobRunsHandler } from './application/queries/list-job-runs.handler.js';
import { ListJobsHandler } from './application/queries/list-jobs.handler.js';
import { OPS_JOB_REPORTER } from './application/services/ops-job-reporter.js';
import { JOB_RUN_REPOSITORY } from './domain/job-run.repository.js';
import { JobRunsRetentionJob } from './infrastructure/jobs/job-runs-retention.job.js';
import { JobRunPrismaRepository } from './infrastructure/persistence/job-run.prisma.repository.js';
import { AdminJobsController } from './presentation/controllers/admin-jobs.controller.js';
import { JobReportedConsumer } from './presentation/events/job-reported.consumer.js';

/** Job reports (plan 96, step 17): other services' runs over the broker, this service's own directly. */
@Module({
  imports: [CqrsModule],
  controllers: [AdminJobsController],
  providers: [
    RecordJobRunHandler,
    ListJobsHandler,
    ListJobRunsHandler,
    JobReportedConsumer,
    JobRunsRetentionJob,
    { provide: JOB_RUN_REPOSITORY, useClass: JobRunPrismaRepository },
    {
      provide: OPS_JOB_REPORTER,
      inject: [CommandBus],
      useFactory: (commandBus: CommandBus) => {
        const logger = new Logger('OpsJobReporter');
        return new OpsJobReporter(
          'operations',
          async (_type, payload) => {
            await commandBus.execute(new RecordJobRunCommand('operations', payload));
          },
          (message) => logger.error(message),
        );
      },
    },
  ],
  exports: [OPS_JOB_REPORTER],
})
export class JobRunsModule {}
