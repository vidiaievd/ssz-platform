import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../config/configuration.js';
import { SweepOrphanRecordingsService } from '../../assets/application/services/sweep-orphan-recordings.service.js';
import { SweepSupersededNarrationsService } from '../../assets/application/services/sweep-superseded-narrations.service.js';
import { SweepAbandonedUploadsService } from '../../assets/application/services/sweep-abandoned-uploads.service.js';
import { SweepOrphanContentAssetsService } from '../../assets/application/services/sweep-orphan-content-assets.service.js';
import { randomUUID } from 'node:crypto';
import type { OpsJobRun } from '@ssz/contracts';
import {
  OPS_JOB_REPORTER,
  type IOpsJobReporter,
} from '../../../shared/application/ports/ops-job-reporter.port.js';
import {
  SWEEP_HISTORY_DAYS,
  summarizeSweepReport,
  type SweepKind,
  type SweepRunMode,
  type SweepTrigger,
} from '../domain/sweep-run.js';
import { SWEEP_RUN_REPOSITORY } from '../domain/sweep-run.repository.interface.js';
import type { ISweepRunRepository } from '../domain/sweep-run.repository.interface.js';

export interface SweepRunRequest {
  trigger: SweepTrigger;
  /** Omitted — the configured nightly mode (`MEDIA_ORPHAN_SWEEP_MODE`). */
  mode?: SweepRunMode;
  actorId?: string | null;
}

/** The four sweeps' reports, as each returns it. */
export type AnySweepReport = { mode: SweepRunMode } & object;

/** A finished run: its `sweep_runs` row (null when history could not be written) and the report. */
export interface SweepRunOutcome {
  runId: string | null;
  report: AnySweepReport;
}

const DAY_MS = 86_400_000;

/**
 * Every way a sweep starts goes through here — the nightly job, the operator's internal route and
 * the admin panel (step 4) — so each run leaves one row in `sweep_runs`.
 *
 * History is secondary to the sweep: if its row cannot be written the sweep still runs (logged).
 * A sweep that throws gets its error written and the error is rethrown to the caller.
 *
 * Every run is also reported to operations-service as `media.<kind>` (plan 96, step 17), with the
 * `sweep_runs` id as its run id: nightly → `timer`, a dry run → `dry_run`, delete → `apply`; a skipped
 * run is `skipped`, an aborted one (references unavailable) or a throw is `failed`. A nightly run that
 * deleted nothing is quiet; a run started by a person never is.
 */
@Injectable()
export class SweepRunner {
  private readonly logger = new Logger(SweepRunner.name);
  /**
   * Kinds with a run going in this process. Set before the first await, so two callers can never
   * both pass `tryRun`'s check. The sweeps keep their own guard as well (`skipped`).
   */
  private readonly inFlight = new Set<SweepKind>();

  constructor(
    private readonly orphanRecordings: SweepOrphanRecordingsService,
    private readonly supersededNarrations: SweepSupersededNarrationsService,
    private readonly abandonedUploads: SweepAbandonedUploadsService,
    private readonly orphanContent: SweepOrphanContentAssetsService,
    @Inject(SWEEP_RUN_REPOSITORY) private readonly runs: ISweepRunRepository,
    private readonly config: ConfigService<AppConfig>,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {}

  /**
   * Runs whatever else is going: a kind already running answers `skipped` from the sweep itself,
   * and that answer is recorded too (nightly job, operator routes).
   */
  async run(kind: SweepKind, request: SweepRunRequest, now: () => Date = () => new Date()): Promise<AnySweepReport> {
    return (await this.execute(kind, request, now)).report;
  }

  /**
   * Runs only when no run of the kind is going in this process; `null` — busy, nothing started and
   * nothing recorded (the admin panel answers 409 `SWEEP_RUNNING`).
   */
  async tryRun(
    kind: SweepKind,
    request: SweepRunRequest,
    now: () => Date = () => new Date(),
  ): Promise<SweepRunOutcome | null> {
    if (this.isRunning(kind)) return null;
    return this.execute(kind, request, now);
  }

  isRunning(kind: SweepKind): boolean {
    return this.inFlight.has(kind);
  }

  private async execute(kind: SweepKind, request: SweepRunRequest, now: () => Date): Promise<SweepRunOutcome> {
    const mode = request.mode ?? this.config.get<AppConfig['orphanSweep']>('orphanSweep')!.mode;
    // A second run of a busy kind (nightly, operator) still goes to the sweep, which skips it; only
    // the first one owns the mark.
    const owns = !this.inFlight.has(kind);
    if (owns) this.inFlight.add(kind);
    try {
      const startedAt = now();
      const runId = await this.startRow(kind, mode, request, startedAt);
      let report: AnySweepReport;
      try {
        report = await this.sweep(kind, mode);
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        await this.finishRow(runId, null, error, now());
        await this.reporter.report(kind, {
          ...this.runBase(runId, startedAt, now(), mode, request),
          quiet: false,
          outcome: 'failed',
          error,
        });
        throw err;
      }
      await this.finishRow(runId, report as Record<string, unknown>, null, now());
      await this.reportRun(kind, runId, startedAt, now(), mode, request, report);

      if (request.trigger === 'nightly') await this.pruneHistory(now());
      return { runId, report };
    } finally {
      if (owns) this.inFlight.delete(kind);
    }
  }

  private runBase(
    runId: string | null,
    startedAt: Date,
    finishedAt: Date,
    mode: SweepRunMode,
    request: SweepRunRequest,
  ): Pick<OpsJobRun, 'runId' | 'startedAt' | 'finishedAt' | 'trigger' | 'mode'> {
    return {
      runId: runId ?? randomUUID(),
      startedAt,
      finishedAt,
      trigger: request.trigger === 'nightly' ? 'timer' : request.trigger,
      mode: mode === 'delete' ? 'apply' : 'dry_run',
    };
  }

  private async reportRun(
    kind: SweepKind,
    runId: string | null,
    startedAt: Date,
    finishedAt: Date,
    mode: SweepRunMode,
    request: SweepRunRequest,
    report: AnySweepReport,
  ): Promise<void> {
    const summary = summarizeSweepReport(kind, report as Record<string, unknown>);
    const base = this.runBase(runId, startedAt, finishedAt, mode, request);
    const counts: Record<string, number> = summary
      ? { scanned: summary.scanned, kept: summary.kept, candidates: summary.candidates, deleted: summary.deleted }
      : {};
    if (summary?.skipped) {
      await this.reporter.report(kind, { ...base, quiet: false, outcome: 'skipped', error: 'already_running', summary: counts });
      return;
    }
    if (summary?.aborted) {
      await this.reporter.report(kind, {
        ...base,
        quiet: false,
        outcome: 'failed',
        error: 'references unavailable — the run stopped',
        summary: counts,
      });
      return;
    }
    await this.reporter.report(kind, {
      ...base,
      quiet: request.trigger === 'nightly' && (summary?.deleted ?? 0) === 0,
      summary: counts,
    });
  }

  private sweep(kind: SweepKind, mode: SweepRunMode): Promise<AnySweepReport> {
    switch (kind) {
      case 'orphan_recordings':
        return this.orphanRecordings.run({ mode });
      case 'superseded_narrations':
        return this.supersededNarrations.run({ mode });
      case 'abandoned_uploads':
        return this.abandonedUploads.run({ mode });
      case 'orphan_content':
        return this.orphanContent.run({ mode });
    }
  }

  private async startRow(kind: SweepKind, mode: SweepRunMode, request: SweepRunRequest, startedAt: Date): Promise<string | null> {
    try {
      return await this.runs.start({
        kind,
        mode,
        trigger: request.trigger,
        actorId: request.actorId ?? null,
        startedAt,
      });
    } catch (err) {
      this.logger.warn(`could not record the start of a ${kind} sweep: ${this.message(err)}`);
      return null;
    }
  }

  private async finishRow(
    runId: string | null,
    report: Record<string, unknown> | null,
    error: string | null,
    finishedAt: Date,
  ): Promise<void> {
    if (!runId) return;
    try {
      await this.runs.finish(runId, { report, error, finishedAt });
    } catch (err) {
      this.logger.warn(`could not record the end of sweep run ${runId}: ${this.message(err)}`);
    }
  }

  /** Keeps `SWEEP_HISTORY_DAYS` of history; run after each nightly sweep (cheap, indexed). */
  private async pruneHistory(now: Date): Promise<void> {
    try {
      const removed = await this.runs.deleteStartedBefore(new Date(now.getTime() - SWEEP_HISTORY_DAYS * DAY_MS));
      if (removed > 0) this.logger.log(`removed ${removed} sweep run(s) older than ${SWEEP_HISTORY_DAYS} days`);
    } catch (err) {
      this.logger.warn(`could not prune sweep history: ${this.message(err)}`);
    }
  }

  private message(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
