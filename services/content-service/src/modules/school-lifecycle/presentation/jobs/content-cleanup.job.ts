import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { IntervalJob } from '../../../../common/jobs/interval-job.js';
import type { AppConfig } from '../../../../config/configuration.js';
import {
  OPS_JOB_REPORTER,
  type IOpsJobReporter,
} from '../../../../shared/application/ports/ops-job-reporter.port.js';
import { RunContentCleanupCommand } from '../../application/commands/school-lifecycle.commands.js';
import type { RunContentCleanupResult } from '../../application/commands/run-content-cleanup.handler.js';

/**
 * The cleanup timer (plan 90, phase 5, step 4c): unfinished school purges, then obsolete courses,
 * every `CONTENT_CLEANUP_INTERVAL_MS` (1 h by default). Reported as `content.content_cleanup` (plan 96,
 * step 17); a run another instance held the lock for is reported by that instance, not here.
 */
@Injectable()
export class ContentCleanupJob extends IntervalJob {
  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<AppConfig>,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {
    super(config.get<AppConfig['schoolPurge']>('schoolPurge')!.cleanupIntervalMs);
  }

  protected async tick(): Promise<void> {
    const startedAt = new Date();
    let result: RunContentCleanupResult;
    try {
      result = await this.commandBus.execute(new RunContentCleanupCommand());
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      await this.reporter.report('content_cleanup', {
        startedAt,
        quiet: false,
        outcome: 'failed',
        error,
      });
      throw err;
    }
    if (!result.ran) return;
    const summary = {
      purgesRetried: result.purgesRetried,
      purgesFailed: result.purgesFailed,
      obsoleteCourses: result.obsolete?.courses ?? 0,
      deletedCourses: result.obsolete?.deletedCourses ?? 0,
      deletedOther: result.obsolete?.deletedOther ?? 0,
      failedOwners: result.obsolete?.failedOwners ?? 0,
    };
    const failed = summary.purgesFailed + summary.failedOwners;
    await this.reporter.report('content_cleanup', {
      startedAt,
      quiet: summary.purgesRetried + summary.deletedCourses + summary.deletedOther + failed === 0,
      outcome: failed > 0 ? 'failed' : 'ok',
      error:
        failed > 0
          ? `${summary.purgesFailed} purge(s), ${summary.failedOwners} owner(s) failed`
          : undefined,
      summary,
    });
  }
}
