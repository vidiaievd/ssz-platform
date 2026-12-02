import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { jobsOverview, knownJobs } from '../../domain/job-run.js';
import { JOB_RUN_REPOSITORY, type IJobRunRepository } from '../../domain/job-run.repository.js';
import { toJobOverviewView, type JobOverviewView } from './job-run.view.js';
import { ListJobsQuery } from './list-jobs.query.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface JobsOverview {
  generatedAt: string;
  items: JobOverviewView[];
}

@QueryHandler(ListJobsQuery)
export class ListJobsHandler implements IQueryHandler<ListJobsQuery, JobsOverview> {
  constructor(@Inject(JOB_RUN_REPOSITORY) private readonly runs: IJobRunRepository) {}

  async execute(): Promise<JobsOverview> {
    const now = new Date();
    const stored = await this.runs.summaries(new Date(now.getTime() - WEEK_MS));
    const byKey = new Map(stored.map((s) => [`${s.service}\u0000${s.job}`, s]));
    // Only the contract's jobs: a job dropped from it leaves its history, not a row on the page.
    const inputs = knownJobs().map(({ service, job, expectedEveryMinutes }) => {
      const s = byKey.get(`${service}\u0000${job}`);
      return {
        service,
        job,
        expectedEveryMinutes,
        lastRun: s?.lastRun ?? null,
        lastFailure: s?.lastFailure ?? null,
        failures7d: s?.failures ?? 0,
      };
    });
    return { generatedAt: now.toISOString(), items: jobsOverview(inputs, now).map(toJobOverviewView) };
  }
}
