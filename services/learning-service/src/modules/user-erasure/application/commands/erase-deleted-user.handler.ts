import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { OPS_EVENT_TYPES, userErasedPayload } from '@ssz/contracts';
import {
  LEARNING_EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../../../shared/application/ports/event-publisher.port.js';
import {
  DELETED_USER_ERASER,
  type ErasedLearnerData,
  type IDeletedUserEraser,
} from '../ports/deleted-user-eraser.port.js';
import { EraseDeletedUserCommand } from './erase-deleted-user.command.js';

/**
 * VoxOrd plan 07, step 3d. Deletes rather than unenrols or cancels: no domain event goes out, because
 * every reader of learning's events (analytics, notification) hears `auth.user.deleted` itself.
 * The one event out is the erasure report (plan 96, step 16), written to the outbox after the erase
 * committed; a failure there is only logged — the report must not undo or repeat the erase.
 */
@CommandHandler(EraseDeletedUserCommand)
export class EraseDeletedUserHandler implements ICommandHandler<EraseDeletedUserCommand> {
  private readonly logger = new Logger(EraseDeletedUserHandler.name);

  constructor(
    @Inject(DELETED_USER_ERASER) private readonly eraser: IDeletedUserEraser,
    @Inject(LEARNING_EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async execute(command: EraseDeletedUserCommand): Promise<ErasedLearnerData> {
    const erased = await this.eraser.erase(command.userId);
    this.logger.log(
      `Erased user ${command.userId}: enrollments=${erased.enrollments} assignments=${erased.assignments} ` +
        `progress=${erased.progress} srsCards=${erased.srsCards} canDo=${erased.canDo} atomFlags=${erased.atomFlags}`,
    );
    try {
      await this.events.publish(
        OPS_EVENT_TYPES.USER_ERASED,
        userErasedPayload('learning', command.userId, {
          enrollments: erased.enrollments,
          assignments: erased.assignments,
          user_progress: erased.progress,
          srs_review_cards: erased.srsCards,
          can_do_progress: erased.canDo,
          atom_flags: erased.atomFlags,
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
