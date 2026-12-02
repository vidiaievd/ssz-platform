import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { IntervalJob } from '../../../../common/jobs/interval-job.js';
import type { AppConfig } from '../../../../config/configuration.js';
import { HandInLapsingSoundSessionsCommand } from '../../application/commands/hand-in-lapsing-sound-sessions/hand-in-lapsing-sound-sessions.command.js';

/**
 * Hands in the pronunciation sessions their learner left, before the probe they stand on runs out
 * (plan 96, step 6, П-18). A timer, because the probe expires while nobody is asking. The window
 * (`SOUND_SESSION_SWEEP_AHEAD_MS`) is wider than the interval, so every session is met at least
 * once while its probe is still alive.
 */
@Injectable()
export class SoundSessionSweepJob extends IntervalJob {
  private readonly aheadMs: number;
  private readonly batch: number;

  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<AppConfig>,
  ) {
    const sweep = config.get<AppConfig['soundSessionSweep']>('soundSessionSweep')!;
    super(sweep.intervalMs);
    this.aheadMs = sweep.aheadMs;
    this.batch = sweep.batch;
  }

  protected async tick(): Promise<void> {
    await this.commandBus.execute(new HandInLapsingSoundSessionsCommand(new Date(), this.aheadMs, this.batch));
  }
}
