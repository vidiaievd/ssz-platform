import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_MAINTENANCE } from '../../infrastructure/queues/queue-names.js';
import { SWEEP_SCHEDULES } from '../sweeps/domain/sweep-run.js';

export const SWEEP_ORPHANS_JOB = 'sweep-orphan-recordings';
const SCHEDULER_ID = 'orphan-recordings-daily';
// The crons live with the sweep kinds (`sweeps/domain/sweep-run.ts`), so the admin overview shows the same ones.
/** Every night at 03:30 server time — after the evening's hand-ins, before the morning's. */
export const SWEEP_CRON = SWEEP_SCHEDULES.orphan_recordings;

// Replaced lesson narrations (plan 74, D5), a quarter of an hour later on the same queue.
export const SWEEP_SUPERSEDED_JOB = 'sweep-superseded-narrations';
const SUPERSEDED_SCHEDULER_ID = 'superseded-narrations-daily';
export const SUPERSEDED_SWEEP_CRON = SWEEP_SCHEDULES.superseded_narrations;

// Uploads asked for and never finished (plan 76, 5.1), between the two.
export const SWEEP_ABANDONED_JOB = 'sweep-abandoned-uploads';
const ABANDONED_SCHEDULER_ID = 'abandoned-uploads-daily';
export const ABANDONED_SWEEP_CRON = SWEEP_SCHEDULES.abandoned_uploads;

// Uploaded content files nothing in content names (plan 76, 5.2), after the narration sweep.
export const SWEEP_CONTENT_JOB = 'sweep-orphan-content-assets';
const CONTENT_SCHEDULER_ID = 'orphan-content-assets-daily';
export const CONTENT_SWEEP_CRON = SWEEP_SCHEDULES.orphan_content;

// A learner's data archives past their 7 days (plan 96, step 15), every hour at :45 — an archive is
// meant to vanish when the screen says it does, not up to a day later.
export const EXPIRE_DATA_EXPORTS_JOB = 'expire-data-exports';
const DATA_EXPORTS_SCHEDULER_ID = 'data-exports-hourly';
export const DATA_EXPORTS_EXPIRY_CRON = '45 * * * *';

/**
 * Keeps one repeating job in the queue. `upsertJobScheduler` is idempotent by id: every replica
 * and every restart declares the same schedule, and redis holds a single one — so the sweep is
 * queued once a night however many instances are up.
 */
@Injectable()
export class OrphanSweepScheduler implements OnModuleInit {
  private readonly logger = new Logger(OrphanSweepScheduler.name);

  constructor(@InjectQueue(QUEUE_MAINTENANCE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.queue.upsertJobScheduler(SCHEDULER_ID, { pattern: SWEEP_CRON }, { name: SWEEP_ORPHANS_JOB });
      this.logger.log(`orphan recording sweep scheduled (${SWEEP_CRON})`);
      await this.queue.upsertJobScheduler(
        SUPERSEDED_SCHEDULER_ID,
        { pattern: SUPERSEDED_SWEEP_CRON },
        { name: SWEEP_SUPERSEDED_JOB },
      );
      this.logger.log(`superseded narration sweep scheduled (${SUPERSEDED_SWEEP_CRON})`);
      await this.queue.upsertJobScheduler(
        ABANDONED_SCHEDULER_ID,
        { pattern: ABANDONED_SWEEP_CRON },
        { name: SWEEP_ABANDONED_JOB },
      );
      this.logger.log(`abandoned upload sweep scheduled (${ABANDONED_SWEEP_CRON})`);
      await this.queue.upsertJobScheduler(
        CONTENT_SCHEDULER_ID,
        { pattern: CONTENT_SWEEP_CRON },
        { name: SWEEP_CONTENT_JOB },
      );
      this.logger.log(`orphan content sweep scheduled (${CONTENT_SWEEP_CRON})`);
      await this.queue.upsertJobScheduler(
        DATA_EXPORTS_SCHEDULER_ID,
        { pattern: DATA_EXPORTS_EXPIRY_CRON },
        { name: EXPIRE_DATA_EXPORTS_JOB },
      );
      this.logger.log(`data export expiry scheduled (${DATA_EXPORTS_EXPIRY_CRON})`);
    } catch (err) {
      // A schedule that cannot be declared must not keep uploads from working.
      this.logger.error(`could not schedule the orphan sweep: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
