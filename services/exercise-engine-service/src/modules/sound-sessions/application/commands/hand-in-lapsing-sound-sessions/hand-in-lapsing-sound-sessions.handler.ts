import { Inject, Logger } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Result } from '../../../../../shared/kernel/result.js';
import {
  ATTEMPT_REPOSITORY,
  type IAttemptRepository,
} from '../../../../attempts/domain/repositories/attempt.repository.js';
import { AbandonAttemptCommand } from '../../../../attempts/application/commands/abandon-attempt/abandon-attempt.command.js';
import { SubmitSoundSessionCommand } from '../submit-sound-session/submit-sound-session.command.js';
import { SOUND_SESSION_SWEEP_LOCK, type ISoundSessionSweepLock } from '../../ports/sound-session.ports.js';
import { SoundSessionLoader } from '../../session-loader.js';
import { sessionHasEvidence } from '../../../domain/session-step.js';
import { TEMPLATE_CODE as SOUND_SESSION } from '../../../domain/sound-session-template.js';
import { HandInLapsingSoundSessionsCommand } from './hand-in-lapsing-sound-sessions.command.js';

export interface HandInLapsingSoundSessionsResult {
  /** False — another instance was in a pass, and this one did nothing. */
  ran: boolean;
  /** Handed in by the learner's own «Сдать» command. */
  handedIn: number;
  /** Nothing to hand in — abandoned, as a start sets such a session aside. */
  abandoned: number;
  /** The hand-in or the abandon refused, or the session is unreadable; left as it is. */
  failed: number;
}

/**
 * A pronunciation session the learner left and did not come back to (plan 96, step 6, П-18,
 * OQ-121 → A). Its takes are paid and measured, but only a hand-in carries the ratings and the
 * `ai_session` flags to learning — and until 1.8-41 only the learner's next start handed one in.
 * A session whose probe is about to run out never will be: past the probe the hand-in refuses.
 *
 * So the engine hands it in itself, shortly before the probe expires, with the same command as
 * the learner's «Сдать» (`SubmitSoundSessionCommand`): one path for the score, the gaps and the
 * flags. A session with nothing to tell (`sessionHasEvidence`) is abandoned instead — an empty
 * hand-in would put a probe attempt with no result on the learner's record for nothing.
 *
 * One pass at a time across instances (advisory lock); the hand-in itself refuses a session that
 * is no longer open, so a pass that meets the learner's own «Сдать» changes nothing twice.
 * A refusal is logged and left: the learner's next start sets the session aside as before.
 */
@CommandHandler(HandInLapsingSoundSessionsCommand)
export class HandInLapsingSoundSessionsHandler implements ICommandHandler<HandInLapsingSoundSessionsCommand> {
  private readonly logger = new Logger(HandInLapsingSoundSessionsHandler.name);

  constructor(
    private readonly commandBus: CommandBus,
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    @Inject(SOUND_SESSION_SWEEP_LOCK) private readonly lock: ISoundSessionSweepLock,
    private readonly sessions: SoundSessionLoader,
  ) {}

  async execute(command: HandInLapsingSoundSessionsCommand): Promise<HandInLapsingSoundSessionsResult> {
    const result: HandInLapsingSoundSessionsResult = { ran: false, handedIn: 0, abandoned: 0, failed: 0 };
    result.ran = await this.lock.run(async () => {
      const until = new Date(command.now.getTime() + command.aheadMs);
      const due = await this.attempts.findOpenOnProbesExpiring(SOUND_SESSION, command.now, until, command.limit);
      for (const { attemptId, userId } of due) {
        const outcome = await this.handIn(attemptId, userId);
        result[outcome]++;
      }
    });

    if (result.handedIn > 0 || result.abandoned > 0 || result.failed > 0) {
      this.logger.log(
        `Lapsing sound sessions: handed in ${result.handedIn}, abandoned ${result.abandoned}, failed ${result.failed}`,
      );
    }
    return result;
  }

  private async handIn(attemptId: string, userId: string): Promise<'handedIn' | 'abandoned' | 'failed'> {
    const loaded = await this.sessions.load(attemptId, userId);
    if (loaded.isFail) {
      this.logger.warn(`Sound session ${attemptId} not handed in: ${loaded.error.code}`);
      return 'failed';
    }

    if (!sessionHasEvidence(loaded.value.state)) {
      const abandoned = await this.commandBus.execute<AbandonAttemptCommand, Result<void, unknown>>(
        new AbandonAttemptCommand(attemptId, userId),
      );
      if (abandoned.isOk) return 'abandoned';
      this.logger.warn(`Sound session ${attemptId} could not be abandoned: ${describe(abandoned.error)}`);
      return 'failed';
    }

    // The attempt was started in `en`; nobody reads the hand-in's answer here.
    const handedIn = await this.commandBus.execute<SubmitSoundSessionCommand, Result<unknown, unknown>>(
      new SubmitSoundSessionCommand(attemptId, userId, 'en'),
    );
    if (handedIn.isOk) return 'handedIn';
    this.logger.warn(`Sound session ${attemptId} not handed in: ${describe(handedIn.error)}`);
    return 'failed';
  }
}

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'code' in error) return String((error as { code: unknown }).code);
  return String(error);
}
