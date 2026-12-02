import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { OPS_EVENT_TYPES, userErasedPayload } from '@ssz/contracts';
import { EventPublisherService } from '../../../../infrastructure/messaging/event-publisher.service.js';
import {
  DELETED_USER_ERASER,
  type ErasedLearnerData,
  type IDeletedUserEraser,
} from '../ports/deleted-user-eraser.port.js';
import { EraseDeletedUserCommand } from './erase-deleted-user.command.js';

/**
 * VoxOrd plan 07, step 3e. The only event out is the erasure report (plan 96, step 16): operations-service
 * learns this share is done. A lost report must not undo or repeat the erase — it is only logged.
 */
@CommandHandler(EraseDeletedUserCommand)
export class EraseDeletedUserHandler implements ICommandHandler<EraseDeletedUserCommand> {
  private readonly logger = new Logger(EraseDeletedUserHandler.name);

  constructor(
    @Inject(DELETED_USER_ERASER) private readonly eraser: IDeletedUserEraser,
    private readonly events: EventPublisherService,
  ) {}

  async execute(command: EraseDeletedUserCommand): Promise<ErasedLearnerData> {
    const erased = await this.eraser.erase(command.userId);
    this.logger.log(
      `Erased user ${command.userId}: directory=${erased.directory} learning=${erased.learning} ` +
        `schoolRecords=${erased.schoolRecords} archivedEvents=${erased.archivedEvents} ` +
        `archivedCallsUnlinked=${erased.archivedCallsUnlinked}`,
    );
    try {
      await this.events.publish(
        OPS_EVENT_TYPES.USER_ERASED,
        userErasedPayload('analytics', command.userId, {
          directory: erased.directory,
          learning: erased.learning,
          school_records: erased.schoolRecords,
          event_archive: erased.archivedEvents,
          event_archive_unlinked: erased.archivedCallsUnlinked,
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
