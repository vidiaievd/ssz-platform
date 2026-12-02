import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { OPS_EVENT_TYPES, userErasedPayload } from '@ssz/contracts';
import {
  CONTENT_EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../../../../shared/application/ports/event-publisher.port.js';
import {
  DELETED_USER_ERASER,
  type ErasedUserContent,
  type IDeletedUserEraser,
} from '../../ports/deleted-user-eraser.port.js';
import { EraseDeletedUserCommand } from './erase-deleted-user.command.js';

/**
 * VoxOrd plan 07, step 3d. Deletes rather than revokes: a revoked entitlement or a captured
 * word with its context sentence still says what this person studied and read.
 * Plan 96, step 16: then `ops.user.erased` (outbox, after the erase committed) tells operations-service
 * this share is done; a failure there is only logged — the report must not undo or repeat the erase.
 * Authored items left for support are not counted as erased.
 */
@CommandHandler(EraseDeletedUserCommand)
export class EraseDeletedUserHandler implements ICommandHandler<EraseDeletedUserCommand> {
  private readonly logger = new Logger(EraseDeletedUserHandler.name);

  constructor(
    @Inject(DELETED_USER_ERASER) private readonly eraser: IDeletedUserEraser,
    @Inject(CONTENT_EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async execute(command: EraseDeletedUserCommand): Promise<ErasedUserContent> {
    const erased = await this.eraser.erase(command.userId);
    this.logger.log(
      `Erased user ${command.userId}: words=${erased.words} personalLists=${erased.personalLists} ` +
        `entitlements=${erased.entitlements} sharesReceived=${erased.sharesReceived}`,
    );
    if (erased.authoredLeft > 0) {
      this.logger.warn(
        `Deleted user ${command.userId} still owns ${erased.authoredLeft} authored item(s) — left for support`,
      );
    }
    try {
      await this.events.publish(
        OPS_EVENT_TYPES.USER_ERASED,
        userErasedPayload('content', command.userId, {
          personal_vocabulary_entries: erased.words,
          personal_vocabulary_lists: erased.personalLists,
          content_entitlements: erased.entitlements,
          content_shares: erased.sharesReceived,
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
