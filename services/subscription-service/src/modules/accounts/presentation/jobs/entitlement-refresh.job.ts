import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { IntervalJob } from '../../../../common/jobs/interval-job.js';
import type { AppConfig } from '../../../../config/configuration.js';
import { OPS_JOB_REPORTER, type IOpsJobReporter } from '../../../../shared/application/ports/ops-reports.js';
import { RefreshDueAccountsCommand } from '../../application/commands/refresh-due-accounts/refresh-due-accounts.command.js';

/**
 * The plan's "daily task", run every minute by default: it only touches accounts whose
 * snapshot time has overtaken (an indexed `next_refresh_at`), so a short interval is cheap
 * and keeps a grant's end from outliving itself by up to a day in ai-service.
 */
@Injectable()
export class EntitlementRefreshJob extends IntervalJob {
  constructor(
    private readonly commands: CommandBus,
    config: ConfigService<AppConfig>,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {
    super(config.get<AppConfig['jobs']>('jobs')!.entitlementRefreshIntervalMs);
  }

  protected async tick(): Promise<void> {
    const startedAt = new Date();
    let refreshed: number;
    try {
      refreshed = await this.commands.execute<RefreshDueAccountsCommand, number>(new RefreshDueAccountsCommand());
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      await this.reporter.report('entitlement_refresh', { startedAt, quiet: false, outcome: 'failed', error });
      throw err;
    }
    if (refreshed > 0) this.logger.log(`Refreshed ${refreshed} account(s) whose entitlements time had changed`);
    await this.reporter.report('entitlement_refresh', { startedAt, quiet: refreshed === 0, summary: { refreshed } });
  }
}
