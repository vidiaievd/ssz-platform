import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../../config/configuration.js';
import { JOB_RUN_RETENTION_DAYS } from '../../domain/job-run.js';
import { JOB_RUN_REPOSITORY, type IJobRunRepository } from '../../domain/job-run.repository.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Trims job runs older than 90 days, hourly. Bookkeeping of the reports themselves: not reported. */
@Injectable()
export class JobRunsRetentionJob implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobRunsRetentionJob.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(JOB_RUN_REPOSITORY) private readonly runs: IJobRunRepository,
    private readonly config: ConfigService<AppConfig>,
  ) {}

  onModuleInit(): void {
    if (this.config.get<AppConfig['app']>('app')?.nodeEnv === 'test') return;
    this.timer = setInterval(() => void this.run(), HOUR_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async run(now: Date = new Date()): Promise<number> {
    try {
      const deleted = await this.runs.deleteFinishedBefore(new Date(now.getTime() - JOB_RUN_RETENTION_DAYS * DAY_MS));
      if (deleted > 0) this.logger.log(`job runs: ${deleted} older than ${JOB_RUN_RETENTION_DAYS} days deleted`);
      return deleted;
    } catch (err) {
      this.logger.error(`job runs retention failed: ${err instanceof Error ? err.message : String(err)}`);
      return 0;
    }
  }
}
