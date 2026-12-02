import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import {
  EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../../../../shared/application/ports/event-publisher.interface.js';
import { UserErasedEvent } from '../../../../../shared/domain/events/user-erased.event.js';
import {
  USER_DATA_ERASER,
  type ErasedUserData,
  type IUserDataEraser,
} from '../../ports/user-data-eraser.interface.js';
import { EraseUserDataCommand } from './erase-user-data.command.js';

/**
 * VoxOrd plan 07, step 3c. Deletes rather than soft-deletes: a `deletedAt` row would keep the
 * name, birth date and placement history of someone who asked for them to be gone.
 * Plan 96, step 16: after the erase, `ops.user.erased` tells operations-service this share is done.
 */
@CommandHandler(EraseUserDataCommand)
export class EraseUserDataHandler implements ICommandHandler<EraseUserDataCommand> {
  private readonly logger = new Logger(EraseUserDataHandler.name);

  constructor(
    @Inject(USER_DATA_ERASER)
    private readonly eraser: IUserDataEraser,
    @Inject(EVENT_PUBLISHER)
    private readonly events: IEventPublisher,
  ) {}

  async execute(command: EraseUserDataCommand): Promise<ErasedUserData> {
    const erased = await this.eraser.erase(command.userId);
    this.logger.log(
      `Erased user ${command.userId}: profiles=${erased.profiles} placement=${erased.placementResults} emailIndex=${erased.emailIndex}`,
    );
    await this.report(command.userId, erased);
    return erased;
  }

  /** Only shown by operations-service: a lost report must not undo or repeat the erase. */
  private async report(userId: string, erased: ErasedUserData): Promise<void> {
    try {
      await this.events.publish(
        new UserErasedEvent(userId, {
          profiles: erased.profiles,
          placement_results: erased.placementResults,
          user_email_index: erased.emailIndex,
        }),
      );
    } catch (err) {
      this.logger.error(
        `Erasure report of ${userId} not sent: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
