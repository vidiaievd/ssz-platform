import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CONTENT_SHARE_REPOSITORY } from '../../domain/repositories/content-share.repository.interface.js';
import type { IContentShareRepository } from '../../domain/repositories/content-share.repository.interface.js';
import {
  OPS_JOB_REPORTER,
  type IOpsJobReporter,
} from '../../../../shared/application/ports/ops-job-reporter.port.js';

/** Revokes shares past their end, daily; reported as `content.content_share_expiry` (plan 96, step 17). */
@Injectable()
export class ContentShareExpiryCron {
  private readonly logger = new Logger(ContentShareExpiryCron.name);

  constructor(
    @Inject(CONTENT_SHARE_REPOSITORY) private readonly shareRepo: IContentShareRepository,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {}

  // Daily at 03:00 Europe/Oslo
  @Cron('0 3 * * *', { timeZone: 'Europe/Oslo' })
  async expireShares(): Promise<void> {
    const startedAt = new Date();
    try {
      const { found, revoked, errors } = await this.run(startedAt);
      await this.reporter.report('content_share_expiry', {
        startedAt,
        quiet: revoked + errors === 0,
        outcome: errors > 0 ? 'failed' : 'ok',
        error: errors > 0 ? `${errors} share(s) not revoked` : undefined,
        summary: { found, revoked, errors },
      });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.logger.error(`Share expiry cron failed: ${error}`);
      await this.reporter.report('content_share_expiry', {
        startedAt,
        quiet: false,
        outcome: 'failed',
        error,
      });
    }
  }

  private async run(now: Date): Promise<{ found: number; revoked: number; errors: number }> {
    this.logger.log('Running content share expiry cron');

    const expired = await this.shareRepo.findExpiredAndNotRevoked(now);
    if (expired.length === 0) {
      this.logger.log('No expired shares found');
      return { found: 0, revoked: 0, errors: 0 };
    }

    let successCount = 0;
    let errorCount = 0;

    for (const share of expired) {
      const result = share.revoke('expired');
      if (result.isFail) {
        this.logger.warn(`Could not revoke share ${share.id}: ${result.error}`);
        errorCount++;
        continue;
      }
      try {
        await this.shareRepo.save(share);
        successCount++;
      } catch (err) {
        this.logger.error(`Failed to persist revocation for share ${share.id}`, err);
        errorCount++;
      }
    }

    this.logger.log(
      `Share expiry cron complete — revoked: ${successCount}, errors: ${errorCount}, total: ${expired.length}`,
    );
    return { found: expired.length, revoked: successCount, errors: errorCount };
  }
}
