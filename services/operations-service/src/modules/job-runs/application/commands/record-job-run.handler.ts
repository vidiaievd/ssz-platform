import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { parseJobReport } from '../../domain/job-run.js';
import { JOB_RUN_REPOSITORY, type IJobRunRepository } from '../../domain/job-run.repository.js';
import { RecordJobRunCommand, type RecordJobRunResult } from './record-job-run.command.js';

@CommandHandler(RecordJobRunCommand)
export class RecordJobRunHandler implements ICommandHandler<RecordJobRunCommand, RecordJobRunResult> {
  constructor(@Inject(JOB_RUN_REPOSITORY) private readonly runs: IJobRunRepository) {}

  async execute(command: RecordJobRunCommand): Promise<RecordJobRunResult> {
    const run = parseJobReport(command.fromService, command.payload);
    if (!run) return 'malformed';
    return (await this.runs.record(run)) ? 'recorded' : 'duplicate';
  }
}
