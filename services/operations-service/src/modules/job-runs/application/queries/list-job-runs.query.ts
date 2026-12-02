import type { Result } from '../../../../shared/kernel/result.js';
import type { JobRunView } from './job-run.view.js';

/** One job's runs, newest first (plan 96, step 17). */
export class ListJobRunsQuery {
  constructor(
    readonly service: string,
    readonly job: string,
    readonly limit: number,
    readonly cursor: string | null,
  ) {}
}

export type ListJobRunsResult = Result<
  { service: string; job: string; items: JobRunView[]; nextCursor: string | null },
  'UNKNOWN_JOB' | 'INVALID_CURSOR'
>;
