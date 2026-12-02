import type { JobHealth, JobRun } from '../../domain/job-run.js';

export interface JobRunView {
  runId: string;
  trigger: JobRun['trigger'];
  mode: JobRun['mode'];
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  outcome: JobRun['outcome'];
  quiet: boolean;
  summary: Record<string, number>;
  error: string | null;
}

export interface JobOverviewView {
  service: string;
  job: string;
  expectedEveryMinutes: number;
  silent: boolean;
  lastRun: JobRunView | null;
  lastFailure: JobRunView | null;
  /** Failed runs in the last 7 days. */
  failures7d: number;
}

export function toJobRunView(run: JobRun): JobRunView {
  return {
    runId: run.runId,
    trigger: run.trigger,
    mode: run.mode,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt.toISOString(),
    durationMs: Math.max(0, run.finishedAt.getTime() - run.startedAt.getTime()),
    outcome: run.outcome,
    quiet: run.quiet,
    summary: run.summary,
    error: run.error,
  };
}

export function toJobOverviewView(h: JobHealth): JobOverviewView {
  return {
    service: h.service,
    job: h.job,
    expectedEveryMinutes: h.expectedEveryMinutes,
    silent: h.silent,
    lastRun: h.lastRun ? toJobRunView(h.lastRun) : null,
    lastFailure: h.lastFailure ? toJobRunView(h.lastFailure) : null,
    failures7d: h.failures7d,
  };
}
