import {
  OPS_JOBS,
  type OpsJobReportedPayload,
  type OpsJobService,
  isKnownOpsJob,
} from '@ssz/contracts';

/**
 * Job reports (plan 96, step 17): what other services' timers did. Shown only — every job keeps its own
 * schedule and rules in its own service; operations-service never starts or stops one.
 */
export type JobOutcome = OpsJobReportedPayload['outcome'];

export interface JobRun {
  id: string;
  service: OpsJobService;
  job: string;
  runId: string;
  trigger: OpsJobReportedPayload['trigger'];
  mode: NonNullable<OpsJobReportedPayload['mode']> | null;
  startedAt: Date;
  finishedAt: Date;
  outcome: JobOutcome;
  quiet: boolean;
  summary: Record<string, number>;
  error: string | null;
}

export type NewJobRun = Omit<JobRun, 'id'>;

/** A job's runs are kept this long. */
export const JOB_RUN_RETENTION_DAYS = 90;

/** A job is silent when nothing came for this many of its expected periods. */
export const SILENT_AFTER_PERIODS = 3;

/** Every known job, in the contract's order. */
export function knownJobs(): Array<{ service: OpsJobService; job: string; expectedEveryMinutes: number }> {
  const out: Array<{ service: OpsJobService; job: string; expectedEveryMinutes: number }> = [];
  for (const [service, jobs] of Object.entries(OPS_JOBS) as Array<[OpsJobService, Record<string, { expectedEveryMinutes: number }>]>) {
    for (const [job, { expectedEveryMinutes }] of Object.entries(jobs)) out.push({ service, job, expectedEveryMinutes });
  }
  return out;
}

const TRIGGERS = ['timer', 'admin', 'operator'] as const;
const OUTCOMES = ['ok', 'failed', 'skipped'] as const;
const MODES = ['dry_run', 'apply'] as const;

/**
 * Checks an incoming report. The service is the exchange's and the payload's own `service` must agree;
 * the job must be one of that service's in `OPS_JOBS` — an unknown one is refused, not stored, so a typo
 * shows as a silent job instead of a stray row.
 */
export function parseJobReport(fromService: OpsJobService, payload: unknown): NewJobRun | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Partial<OpsJobReportedPayload>;
  if (p.service !== fromService || typeof p.job !== 'string' || !isKnownOpsJob(fromService, p.job)) return null;
  if (typeof p.runId !== 'string' || !p.runId || p.runId.length > 128) return null;
  if (!TRIGGERS.includes(p.trigger as never) || !OUTCOMES.includes(p.outcome as never)) return null;
  if (p.mode !== undefined && !MODES.includes(p.mode as never)) return null;
  const startedAt = dateOf(p.startedAt);
  const finishedAt = dateOf(p.finishedAt);
  if (!startedAt || !finishedAt) return null;
  const summary: Record<string, number> = {};
  if (typeof p.summary === 'object' && p.summary !== null) {
    for (const [key, n] of Object.entries(p.summary)) {
      if (typeof n === 'number' && Number.isFinite(n)) summary[key] = n;
    }
  }
  return {
    service: fromService,
    job: p.job,
    runId: p.runId,
    trigger: p.trigger!,
    mode: p.mode ?? null,
    startedAt,
    finishedAt,
    outcome: p.outcome!,
    quiet: p.outcome === 'ok' && p.quiet === true,
    summary,
    error: typeof p.error === 'string' && p.error ? p.error.slice(0, 500) : null,
  };
}

function dateOf(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export interface JobHealthInput {
  service: OpsJobService;
  job: string;
  expectedEveryMinutes: number;
  lastRun: JobRun | null;
  lastFailure: JobRun | null;
  failures7d: number;
}

export interface JobHealth extends JobHealthInput {
  /** Nothing came for `SILENT_AFTER_PERIODS` expected periods, or never. */
  silent: boolean;
}

/**
 * The jobs page order: silent first, then those whose last run failed, then the rest; inside a group the
 * contract's order. A job that never reported is silent.
 */
export function jobsOverview(inputs: JobHealthInput[], now: Date): JobHealth[] {
  const rank = (h: JobHealth) => (h.silent ? 0 : h.lastRun?.outcome === 'failed' ? 1 : 2);
  return inputs
    .map((input, index) => {
      const limitMs = input.expectedEveryMinutes * SILENT_AFTER_PERIODS * 60_000;
      const silent = !input.lastRun || now.getTime() - input.lastRun.finishedAt.getTime() > limitMs;
      return { health: { ...input, silent }, index };
    })
    .sort((a, b) => rank(a.health) - rank(b.health) || a.index - b.index)
    .map(({ health }) => health);
}

/** Opaque to the panel: the last row's (finishedAt, id). */
export function encodeRunCursor(finishedAt: Date, id: string): string {
  return Buffer.from(`${finishedAt.toISOString()}|${id}`).toString('base64url');
}

/** null for anything that is not a cursor this service made. */
export function decodeRunCursor(cursor: string): { finishedAt: Date; id: string } | null {
  const text = Buffer.from(cursor, 'base64url').toString('utf8');
  const bar = text.indexOf('|');
  if (bar < 0) return null;
  const finishedAt = new Date(text.slice(0, bar));
  const id = text.slice(bar + 1);
  if (Number.isNaN(finishedAt.getTime()) || !id) return null;
  return { finishedAt, id };
}
