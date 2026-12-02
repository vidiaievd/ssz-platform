import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { isKnownOpsJob, type OpsJobService } from '@ssz/contracts';
import { Result } from '../../../../shared/kernel/result.js';
import { decodeRunCursor } from '../../domain/job-run.js';
import { JOB_RUN_REPOSITORY, type IJobRunRepository } from '../../domain/job-run.repository.js';
import { toJobRunView } from './job-run.view.js';
import { ListJobRunsQuery, type ListJobRunsResult } from './list-job-runs.query.js';

@QueryHandler(ListJobRunsQuery)
export class ListJobRunsHandler implements IQueryHandler<ListJobRunsQuery, ListJobRunsResult> {
  constructor(@Inject(JOB_RUN_REPOSITORY) private readonly runs: IJobRunRepository) {}

  async execute(query: ListJobRunsQuery): Promise<ListJobRunsResult> {
    if (!isKnownOpsJob(query.service, query.job)) return Result.fail('UNKNOWN_JOB');
    let cursor: { finishedAt: Date; id: string } | null = null;
    if (query.cursor) {
      cursor = decodeRunCursor(query.cursor);
      if (!cursor) return Result.fail('INVALID_CURSOR');
    }
    const page = await this.runs.runs(query.service as OpsJobService, query.job, query.limit, cursor);
    return Result.ok({
      service: query.service,
      job: query.job,
      items: page.items.map(toJobRunView),
      nextCursor: page.nextCursor,
    });
  }
}
