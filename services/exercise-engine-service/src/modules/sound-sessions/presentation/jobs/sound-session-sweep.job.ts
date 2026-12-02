import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { IntervalJob } from '../../../../common/jobs/interval-job.js';
import type { AppConfig } from '../../../../config/configuration.js';
import {
  OPS_JOB_REPORTER,
  type IOpsJobReporter,
} from '../../../../shared/application/ports/ops-job-reporter.port.js';
import { HandInLapsingSoundSessionsCommand } from '../../application/commands/hand-in-lapsing-sound-sessions/hand-in-lapsing-sound-sessions.command.js';
import type { HandInLapsingSoundSessionsResult } from '../../application/commands/hand-in-lapsing-sound-sessions/hand-in-lapsing-sound-sessions.handler.js';

/**
 * Hands in the pronunciation sessions their learner left, before the probe they stand on runs out
 * (plan 96, step 6, П-18). A timer, because the probe expires while nobody is asking. The window
 * (`SOUND_SESSION_SWEEP_AHEAD_MS`) is wider than the interval, so every session is met at least
 * once while its probe is still alive. Reported as `exercise-engine.sound_session_sweep` (plan 96,
 * step 17); a pass another instance held is reported by that instance.
 */
@Injectable()
export class SoundSessionSweepJob extends IntervalJob {
  private readonly aheadMs: number;
  private readonly batch: number;

  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<AppConfig>,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {
    const sweep = config.get<AppConfig['soundSessionSweep']>('soundSessionSweep')!;
    super(sweep.intervalMs);
    this.aheadMs = sweep.aheadMs;
    this.batch = sweep.batch;
  }

  protected async tick(): Promise<void> {
    const startedAt = new Date();
    let result: HandInLapsingSoundSessionsResult;
    try {
      result = await this.commandBus.execute(
        new HandInLapsingSoundSessionsCommand(startedAt, this.aheadMs, this.batch),
      );
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      await this.reporter.report('sound_session_sweep', { startedAt, quiet: false, outcome: 'failed', error });
      throw err;
    }
    if (!result.ran) return;
    const { handedIn, abandoned, failed } = result;
    await this.reporter.report('sound_session_sweep', {
      startedAt,
      quiet: handedIn + abandoned + failed === 0,
      outcome: failed > 0 ? 'failed' : 'ok',
      error: failed > 0 ? `${failed} session(s) left as they were` : undefined,
      summary: { handedIn, abandoned, failed },
    });
  }
}
