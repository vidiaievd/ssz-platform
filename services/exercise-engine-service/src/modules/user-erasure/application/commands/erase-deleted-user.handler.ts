import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { OPS_EVENT_TYPES, userErasedPayload } from '@ssz/contracts';
import { EVENT_PUBLISHER, type IEventPublisher } from '../../../../shared/application/ports/event-publisher.port.js';
import {
  DELETED_USER_ERASER,
  type ErasedLearnerAttempts,
  type IDeletedUserEraser,
} from '../ports/deleted-user-eraser.port.js';
import { EraseDeletedUserCommand } from './erase-deleted-user.command.js';

/**
 * VoxOrd plan 07, step 3d. Deletes rather than anonymises: an essay or a transcript names
 * its writer without any user id. A work waiting in a review queue leaves it with the row.
 * Plan 96, step 16: then `ops.user.erased` tells operations-service this share is done; a lost
 * report must not undo or repeat the erase, so a publish failure is only logged.
 */
@CommandHandler(EraseDeletedUserCommand)
export class EraseDeletedUserHandler implements ICommandHandler<EraseDeletedUserCommand> {
  private readonly logger = new Logger(EraseDeletedUserHandler.name);

  constructor(
    @Inject(DELETED_USER_ERASER) private readonly eraser: IDeletedUserEraser,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async execute(command: EraseDeletedUserCommand): Promise<ErasedLearnerAttempts> {
    const erased = await this.eraser.erase(command.userId);
    this.logger.log(`Erased user ${command.userId}: attempts=${erased.attempts} probes=${erased.probes}`);
    try {
      await this.events.publish(
        OPS_EVENT_TYPES.USER_ERASED,
        userErasedPayload('exercise-engine', command.userId, {
          attempts: erased.attempts,
          probe_tasks: erased.probes,
        }),
      );
    } catch (err) {
      this.logger.error(
        `Erasure report of ${command.userId} not sent: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return erased;
  }
}
