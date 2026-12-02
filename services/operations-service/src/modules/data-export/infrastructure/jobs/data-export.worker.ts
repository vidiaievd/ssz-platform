import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import type { AppConfig } from '../../../../config/configuration.js';
import { DataExportCollector } from '../../application/services/data-export-collector.js';
import { DataExportMaintenance } from '../../application/services/data-export-maintenance.js';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import {
  OPS_JOB_REPORTER,
  type OpsJobReporter,
} from '../../../job-runs/application/services/ops-job-reporter.js';

const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;
/** The first upkeep pass a minute after start: a restart is exactly when a collection was cut off. */
const MAINTENANCE_FIRST_RUN_MS = 60 * 1000;

/**
 * Runs the collector on waiting requests, one at a time per replica; replicas share the queue through
 * `claimNext` (`FOR UPDATE SKIP LOCKED`). Also the hourly upkeep of the request rows. Plain timers: the
 * period comes from the environment, and no other job of this service needs a scheduler yet.
 */
@Injectable()
export class DataExportWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DataExportWorker.name);
  private timers: NodeJS.Timeout[] = [];
  private busy = false;

  constructor(
    @Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository,
    private readonly collector: DataExportCollector,
    private readonly maintenance: DataExportMaintenance,
    private readonly config: ConfigService<AppConfig>,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: OpsJobReporter,
  ) {}

  onModuleInit(): void {
    if (this.config.get<AppConfig['app']>('app')?.nodeEnv === 'test') return;
    const poll = this.config.get<AppConfig['dataExport']>('dataExport')!.pollIntervalMs;
    this.timers.push(setInterval(() => void this.tick(), poll));
    this.timers.push(setTimeout(() => void this.upkeep(), MAINTENANCE_FIRST_RUN_MS));
    this.timers.push(setInterval(() => void this.upkeep(), MAINTENANCE_INTERVAL_MS));
    this.logger.log(`data export collector polling every ${poll} ms`);
  }

  onModuleDestroy(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
  }

  /** Takes waiting requests until none is left; a tick that finds the previous one still running returns. */
  async tick(): Promise<number> {
    if (this.busy) return 0;
    this.busy = true;
    let handled = 0;
    try {
      for (;;) {
        const request = await this.exports.claimNext(new Date());
        if (!request) break;
        handled += 1;
        try {
          await this.collector.collect(request);
        } catch (err) {
          // A bug or a database outage mid-way: the row stays `collecting` and the upkeep fails it later.
          this.logger.error(`export ${request.id}: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
        }
      }
    } catch (err) {
      this.logger.error(`data export queue unreadable: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.busy = false;
    }
    return handled;
  }

  /** The hourly upkeep; reported as `operations.data_export_cleanup` (plan 96, step 17). */
  async upkeep(): Promise<void> {
    const startedAt = new Date();
    try {
      const report = await this.maintenance.run(startedAt);
      await this.reporter.report('data_export_cleanup', {
        startedAt,
        quiet: report.expired + report.interrupted + report.deleted === 0,
        summary: { ...report },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`data export upkeep failed: ${message}`);
      await this.reporter.report('data_export_cleanup', { startedAt, quiet: false, outcome: 'failed', error: message });
    }
  }
}
