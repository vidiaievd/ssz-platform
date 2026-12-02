// Contracts of operations-service (plan 96, sessions 6–9): the learner's data export (GDPR art. 15 / 20)
// and the reports other services send it — erasure confirmations and the outcome of their own jobs.
// operations-service only collects and shows; every job keeps its own timer and rules in its own service.

// ─── Services that hold a learner's data ─────────────────────────────────────

/**
 * Every service that keeps data about a user: the one list for both directions. The export collector asks
 * each of them for its section; the erasure ledger waits for each of them to confirm `auth.user.deleted`.
 * A service joins this list together with its export route and its erasure report.
 */
export const USER_DATA_SERVICES = [
  'auth',
  'user-profile',
  'organization',
  'content',
  'learning',
  'exercise-engine',
  'media',
  'notification',
  'analytics',
  'scheduling',
  'ai',
  'subscription',
] as const;

export type UserDataService = (typeof USER_DATA_SERVICES)[number];

/** Narrows an unknown value (a payload field, a query argument) to a known service; anything else is null. */
export function parseUserDataService(value: unknown): UserDataService | null {
  return typeof value === 'string' && (USER_DATA_SERVICES as readonly string[]).includes(value)
    ? (value as UserDataService)
    : null;
}

// ─── Data export: one section per service ────────────────────────────────────

/** Bumped when a section's shape changes in a way a reader of an old archive would misread. */
export const USER_DATA_EXPORT_FORMAT_VERSION = 1;

/**
 * Internal route every service in `USER_DATA_SERVICES` serves (relative to its `/api/v1` prefix).
 * Guarded by the service's internal token, sent in `USER_DATA_EXPORT_TOKEN_HEADER[service]`.
 * A user the service never saw answers 200 with empty sections. notification and organization also take
 * `?email=` — letters and invitations sent to the address before it had an account, as their erasure
 * does. A file several sections point at (a recording is in media's `files` and in exercise-engine's
 * `attempts`) comes once per section; the collector keeps one link per `assetId`.
 */
export const USER_DATA_EXPORT_ROUTE = 'internal/users/:userId/export';

/**
 * The header each service reads its internal token from. Two services took `x-service-token` before
 * the platform settled on `x-internal-token`; the collector must send the right one or get a 401.
 */
export const USER_DATA_EXPORT_TOKEN_HEADER: Record<UserDataService, 'x-internal-token' | 'x-service-token'> = {
  auth: 'x-internal-token',
  'user-profile': 'x-service-token',
  organization: 'x-internal-token',
  content: 'x-internal-token',
  learning: 'x-service-token',
  'exercise-engine': 'x-internal-token',
  media: 'x-internal-token',
  notification: 'x-internal-token',
  analytics: 'x-internal-token',
  scheduling: 'x-internal-token',
  ai: 'x-internal-token',
  subscription: 'x-internal-token',
};

/** The route with the user filled in. */
export function userDataExportPath(userId: string): string {
  return USER_DATA_EXPORT_ROUTE.replace(':userId', encodeURIComponent(userId));
}

/**
 * A file of the user's that the archive points at instead of carrying it (voice recordings, uploads).
 * The collector turns `assetId` into a link on operations-service's own route, which signs a media URL for
 * one hour on every open and only while the archive lives (plan 96, Q3).
 */
export interface UserDataExportAssetRef {
  assetId: string;
  /** Section and row that mention the file, e.g. `attempts` — lets README group the links. */
  section: string;
  /** Media asset kind as media-service names it, e.g. `recording`. */
  kind: string;
  createdAt: string;
  /** Free label for the reader, e.g. the exercise title or the prompt; never a storage key. */
  label?: string;
}

/**
 * What `GET internal/users/:userId/export` answers. `sections` keys are stable names in English
 * (`profile`, `enrollments`, `attempts` …), each a list of plain rows: what the user made or what was
 * derived about them. Rows carry no `processed_events`, outbox or other bookkeeping, no secrets
 * (tokens, password or MFA material), no prompt texts; ids stay only where they join rows of the archive.
 */
export interface UserDataExportSection {
  service: UserDataService;
  formatVersion: number;
  userId: string;
  generatedAt: string;
  sections: Record<string, unknown[]>;
  assets: UserDataExportAssetRef[];
}

/** What a service's reader gathers; `userDataExportSection` wraps it into the answer. */
export interface UserDataExportContent {
  sections: Record<string, unknown[]>;
  assets: UserDataExportAssetRef[];
}

/** The answer of `GET internal/users/:userId/export`: one place for the envelope every service sends. */
export function userDataExportSection(
  service: UserDataService,
  userId: string,
  content: UserDataExportContent,
  now: Date = new Date(),
): UserDataExportSection {
  return {
    service,
    formatVersion: USER_DATA_EXPORT_FORMAT_VERSION,
    userId,
    generatedAt: now.toISOString(),
    sections: content.sections,
    assets: content.assets,
  };
}

// ─── Reports to operations-service ────────────────────────────────────────────

/**
 * Routing keys. Like `admin.action.performed`, each service publishes them on its own exchange and
 * operations-service binds the same key on each exchange; the service is taken from the exchange, the
 * payload's `service` is only cross-checked.
 */
export const OPS_EVENT_TYPES = {
  /** A service finished its share of `auth.user.deleted`. */
  USER_ERASED: 'ops.user.erased',
  /** A service's job ran (see `OPS_JOBS`). */
  JOB_REPORTED: 'ops.job.reported',
  /** operations-service: a learner's archive is ready (notification sends the letter). */
  DATA_EXPORT_READY: 'ops.data_export.ready',
} as const;

/**
 * Published after the service's erasure transaction committed — once per `auth.user.deleted`, a redelivery
 * that finds nothing to do sends `nothing_to_erase`. A failed erasure sends nothing (the consumer retries);
 * operations-service marks a user `overdue` when a service stays silent too long.
 */
export interface UserErasedPayload {
  service: UserDataService;
  userId: string;
  erasedAt: string;
  outcome: 'erased' | 'nothing_to_erase';
  /** Rows removed (or anonymised) per table, e.g. `{ attempts: 12 }`; empty when nothing was found. */
  counts: Record<string, number>;
}

/**
 * The report a service publishes after its erasure: `outcome` follows the counts (all zero → nothing was
 * left to erase, e.g. a redelivery or a user the service never saw). Zero entries are dropped.
 */
export function userErasedPayload(
  service: UserDataService,
  userId: string,
  counts: Record<string, number>,
  now: Date = new Date(),
): UserErasedPayload {
  const kept: Record<string, number> = {};
  for (const [table, n] of Object.entries(counts)) {
    if (Number.isFinite(n) && n > 0) kept[table] = Math.trunc(n);
  }
  return {
    service,
    userId,
    erasedAt: now.toISOString(),
    outcome: Object.keys(kept).length > 0 ? 'erased' : 'nothing_to_erase',
    counts: kept,
  };
}

/**
 * The exchange each service publishes its `ops.*` reports on (its own one, as for `admin.action.performed`).
 * operations-service binds `ops.user.erased` / `ops.job.reported` on every exchange listed here.
 */
export const OPS_REPORT_EXCHANGES: Record<UserDataService | 'operations', string> = {
  auth: 'auth.events',
  'user-profile': 'profile.events',
  organization: 'organization.events',
  content: 'content.events',
  learning: 'learning.events',
  'exercise-engine': 'exercise-engine.events',
  media: 'media.events',
  notification: 'notification.events',
  analytics: 'analytics.events',
  scheduling: 'scheduling.events',
  ai: 'ai.events',
  subscription: 'subscription.events',
  operations: 'operations.events',
};

// ─── Job reports ──────────────────────────────────────────────────────────────

/**
 * Jobs that report, per service. Names are snake_case and stable (the admin page groups by them);
 * media's are the sweep kinds it already stores in `sweep_runs`. A job joins this list together with its
 * publisher. operations-service flags a job as silent when nothing came for `expectedEveryMinutes` × 3.
 */
export const OPS_JOBS = {
  auth: { account_purge: { expectedEveryMinutes: 60 } },
  organization: { school_lifecycle: { expectedEveryMinutes: 60 } },
  content: {
    content_cleanup: { expectedEveryMinutes: 60 },
    content_share_expiry: { expectedEveryMinutes: 24 * 60 },
  },
  'exercise-engine': {
    sound_session_sweep: { expectedEveryMinutes: 60 },
    ai_verdict_term: { expectedEveryMinutes: 60 },
  },
  media: {
    orphan_recordings: { expectedEveryMinutes: 24 * 60 },
    superseded_narrations: { expectedEveryMinutes: 24 * 60 },
    abandoned_uploads: { expectedEveryMinutes: 24 * 60 },
    orphan_content: { expectedEveryMinutes: 24 * 60 },
  },
  notification: {
    lesson_reminders: { expectedEveryMinutes: 24 * 60 },
    review_digest: { expectedEveryMinutes: 24 * 60 },
    review_term_warning: { expectedEveryMinutes: 60 },
  },
  scheduling: { alert_escalation: { expectedEveryMinutes: 60 } },
  subscription: { entitlement_refresh: { expectedEveryMinutes: 60 } },
  ai: {
    quota_reconcile: { expectedEveryMinutes: 24 * 60 },
    ledger_spool_drain: { expectedEveryMinutes: 60 },
  },
  operations: { data_export_cleanup: { expectedEveryMinutes: 60 } },
} as const satisfies Record<string, Record<string, { expectedEveryMinutes: number }>>;

export type OpsJobService = keyof typeof OPS_JOBS;

/** `true` when `job` is a known job of `service`. */
export function isKnownOpsJob(service: string, job: string): boolean {
  const jobs = (OPS_JOBS as Record<string, Record<string, unknown>>)[service];
  return jobs !== undefined && Object.prototype.hasOwnProperty.call(jobs, job);
}

/**
 * At most one report of a quiet run (`ok`, nothing changed) per job per this many ms: a job ticking every
 * minute would otherwise fill the history with empty rows. Runs that changed something, failed or were
 * skipped are always reported.
 */
export const OPS_QUIET_REPORT_INTERVAL_MS = 60 * 60 * 1000;

/**
 * One run of a job. Published after the run, outside its transaction; a failed publish is only logged —
 * a report must never fail the job.
 */
export interface OpsJobReportedPayload {
  service: OpsJobService;
  job: string;
  /** Unique per run (UUID); media passes its `sweep_runs.id`. */
  runId: string;
  trigger: 'timer' | 'admin' | 'operator';
  /** Only for jobs that can run without changing anything (media sweeps). */
  mode?: 'dry_run' | 'apply';
  startedAt: string;
  finishedAt: string;
  outcome: 'ok' | 'failed' | 'skipped';
  /** `true` when the run changed nothing (used for the quiet-run throttle and shown dimmed). */
  quiet: boolean;
  /** Counters the job already logs, e.g. `{ scanned: 120, deleted: 3 }`; numbers only. */
  summary: Record<string, number>;
  /** Failure reason for `failed`, skip reason for `skipped` (e.g. `already_running`); no stack traces. */
  error?: string;
}

/** What a job knows about one of its runs; `opsJobReport` turns it into the event payload. */
export interface OpsJobRun {
  startedAt: Date;
  /** Defaults to now. */
  finishedAt?: Date;
  /** Defaults to `ok`. */
  outcome?: OpsJobReportedPayload['outcome'];
  /** `true` when the run changed nothing. A failed or skipped run is never quiet. */
  quiet: boolean;
  summary?: Record<string, number>;
  error?: string;
  /** Defaults to `timer`. */
  trigger?: OpsJobReportedPayload['trigger'];
  mode?: OpsJobReportedPayload['mode'];
  /** Defaults to a fresh UUID; media passes its `sweep_runs.id`. */
  runId?: string;
}

/** Longest `error` a report carries; the first line only — never a stack trace. */
export const OPS_JOB_ERROR_MAX_LENGTH = 300;

/** The payload of `ops.job.reported` for one run (plan 96, step 17). */
export function opsJobReport(service: OpsJobService, job: string, run: OpsJobRun): OpsJobReportedPayload {
  const outcome = run.outcome ?? 'ok';
  const summary: Record<string, number> = {};
  for (const [key, n] of Object.entries(run.summary ?? {})) {
    if (typeof n === 'number' && Number.isFinite(n)) summary[key] = n;
  }
  const payload: OpsJobReportedPayload = {
    service,
    job,
    runId: run.runId ?? globalThis.crypto.randomUUID(),
    trigger: run.trigger ?? 'timer',
    startedAt: run.startedAt.toISOString(),
    finishedAt: (run.finishedAt ?? new Date()).toISOString(),
    outcome,
    quiet: outcome === 'ok' && run.quiet,
    summary,
  };
  if (run.mode) payload.mode = run.mode;
  if (run.error) payload.error = run.error.split('\n')[0]!.slice(0, OPS_JOB_ERROR_MAX_LENGTH);
  return payload;
}

/**
 * Sends a service's job reports: builds the payload, holds back quiet runs to one per job per
 * `OPS_QUIET_REPORT_INTERVAL_MS` (per process — a second replica may send its own), and never throws —
 * a report must not fail the job. `publish` is the service's own publisher (outbox or direct) writing
 * `ops.job.reported` on its exchange; `onError` is where a failed publish is logged.
 */
export class OpsJobReporter {
  private readonly lastQuiet = new Map<string, number>();

  constructor(
    private readonly service: OpsJobService,
    private readonly publish: (eventType: string, payload: OpsJobReportedPayload) => Promise<void>,
    private readonly onError: (message: string) => void,
    private readonly quietIntervalMs: number = OPS_QUIET_REPORT_INTERVAL_MS,
  ) {}

  /** `true` when the report went out (or was handed to the outbox), `false` when held back or failed. */
  async report(job: string, run: OpsJobRun): Promise<boolean> {
    try {
      const payload = opsJobReport(this.service, job, run);
      const now = Date.parse(payload.finishedAt);
      if (payload.quiet) {
        const last = this.lastQuiet.get(job);
        if (last !== undefined && now - last < this.quietIntervalMs) return false;
      }
      await this.publish(OPS_EVENT_TYPES.JOB_REPORTED, payload);
      // Any report shows the job alive, so the next quiet one waits a full interval after it.
      this.lastQuiet.set(job, now);
      return true;
    } catch (err) {
      this.onError(`ops.job.reported for ${job} not sent: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }
}

// ─── The learner's archive (plan 96, step 15) ────────────────────────────────

/** Media asset kind of a finished archive: owned by the user, made only by operations-service. */
export const DATA_EXPORT_ASSET_KIND = 'data_export';

/**
 * How long an archive lives. operations-service stops signing its links after this, media's own pass
 * deletes the file after it — both read this one number.
 */
export const DATA_EXPORT_RETENTION_DAYS = 7;

/**
 * A learner asks for a new archive at most once per this many days (counted from the last request that
 * did not fail); support makes an extra one (step 17). GDPR art. 12(5) allows refusing manifestly
 * excessive requests, not a single one per lifetime.
 */
export const DATA_EXPORT_MIN_INTERVAL_DAYS = 30;

/** `ops.data_export.ready` — notification-service writes the letter; the link points at the web screen. */
export interface DataExportReadyPayload {
  exportId: string;
  userId: string;
  expiresAt: string;
}
