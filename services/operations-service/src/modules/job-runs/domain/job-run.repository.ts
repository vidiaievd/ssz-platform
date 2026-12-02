import type { OpsJobService } from '@ssz/contracts';
import type { JobRun, NewJobRun } from './job-run.js';

export const JOB_RUN_REPOSITORY = Symbol('JOB_RUN_REPOSITORY');

export interface JobRunPage {
  items: JobRun[];
  /** Pass back as `cursor` for the next (older) page; null on the last one. */
  nextCursor: string | null;
}

export interface IJobRunRepository {
  /** `false` when this run of this service was already stored (a redelivery). */
  record(run: NewJobRun): Promise<boolean>;

  /** Per (service, job): the newest run, the newest failed run, failures since `failuresSince`. */
  summaries(failuresSince: Date): Promise<
    Array<{ service: string; job: string; lastRun: JobRun; lastFailure: JobRun | null; failures: number }>
  >;

  /** One job's runs, newest first, keyset on (finishedAt, id). */
  runs(service: OpsJobService, job: string, limit: number, cursor: { finishedAt: Date; id: string } | null): Promise<JobRunPage>;

  /** Deletes runs finished before the date; returns how many. */
  deleteFinishedBefore(before: Date): Promise<number>;
}
