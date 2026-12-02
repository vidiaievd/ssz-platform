import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import type { Env } from '../../../../config/configuration.js';
import { IntervalJob } from '../../../../common/jobs/interval-job.js';
import {
  OPS_JOB_REPORTER,
  type IOpsJobReporter,
} from '../../../../shared/application/ports/ops-job-reporter.port.js';
import {
  RunSchoolLifecycleCommand,
  type SchoolLifecycleRunResult,
} from '../../application/commands/run-school-lifecycle.command.js';

/**
 * The lifecycle timer (plan 90, phase 5): every `SCHOOL_LIFECYCLE_INTERVAL_MS` (10 min by default).
 * Each run is reported as `organization.school_lifecycle` (plan 96, step 17); a run another replica held
 * the lock for is not — that replica reports it. Schools that failed make the run `failed`.
 */
@Injectable()
export class SchoolLifecycleJob extends IntervalJob {
  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<Env>,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {
    super(config.get('SCHOOL_LIFECYCLE_INTERVAL_MS') ?? 600_000);
  }

  protected async tick(): Promise<void> {
    const startedAt = new Date();
    let result: SchoolLifecycleRunResult;
    try {
      result = await this.commandBus.execute(new RunSchoolLifecycleCommand());
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      await this.reporter.report('school_lifecycle', { startedAt, quiet: false, outcome: 'failed', error });
      throw err;
    }
    if (!result.ran) return;
    const { closed, purged, reminded, failed } = result;
    await this.reporter.report('school_lifecycle', {
      startedAt,
      quiet: closed + purged + reminded + failed === 0,
      outcome: failed > 0 ? 'failed' : 'ok',
      error: failed > 0 ? `${failed} school(s) failed` : undefined,
      summary: { closed, purged, reminded, failed },
    });
  }
}
