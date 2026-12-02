import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { OPS_EVENT_TYPES, userErasedPayload } from '@ssz/contracts';
import {
  SCHEDULING_EVENT_PUBLISHER,
  type ISchedulingEventPublisher,
} from '../../../../infrastructure/messaging/scheduling-event-publisher.service.js';
import {
  DELETED_USER_ERASER,
  type ErasedLearnerData,
  type IDeletedUserEraser,
} from '../ports/deleted-user-eraser.port.js';
import { EraseDeletedUserCommand } from './erase-deleted-user.command.js';

/**
 * VoxOrd plan 07, step 3e. No domain event goes out: a lesson's attendance count and its log stay as
 * the teacher wrote them, and a score dropping out only changes the exam's average.
 * The one event out is the erasure report (plan 96, step 16), written to the outbox after the erase
 * committed; a failure there is only logged — the report must not undo or repeat the erase.
 */
@CommandHandler(EraseDeletedUserCommand)
export class EraseDeletedUserHandler implements ICommandHandler<EraseDeletedUserCommand> {
  private readonly logger = new Logger(EraseDeletedUserHandler.name);

  constructor(
    @Inject(DELETED_USER_ERASER) private readonly eraser: IDeletedUserEraser,
    @Inject(SCHEDULING_EVENT_PUBLISHER) private readonly events: ISchedulingEventPublisher,
  ) {}

  async execute(command: EraseDeletedUserCommand): Promise<ErasedLearnerData> {
    const erased = await this.eraser.erase(command.userId);
    this.logger.log(
      `Erased user ${command.userId}: lessonScores=${erased.lessonScores} memberships=${erased.memberships}`,
    );
    try {
      await this.events.publish(
        OPS_EVENT_TYPES.USER_ERASED,
        userErasedPayload('scheduling', command.userId, {
          lesson_scores: erased.lessonScores,
          school_memberships: erased.memberships,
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
