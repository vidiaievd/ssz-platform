import { Inject, Injectable, Logger } from '@nestjs/common';
import type { IMessageHandler, MessageMeta } from '../../../infrastructure/messaging/message-handler.interface.js';
import { EVENT_PUBLISHER, type IEventPublisher } from '../../../infrastructure/messaging/rabbitmq-event-publisher.js';
import { NotificationsRepository } from '../notifications.repository.js';
import { AUTH_EVENT_TYPES, OPS_EVENT_TYPES, userErasedPayload } from '@ssz/contracts';
import type { UserDeletedPayload } from '@ssz/contracts';

/**
 * The account's deletion grace is over (VoxOrd plan 07, step 3c); nothing of it stays here.
 * Plan 96, step 16: then `ops.user.erased` tells operations-service this share is done.
 */
@Injectable()
export class UserDeletedHandler implements IMessageHandler<UserDeletedPayload> {
  readonly routingKey = AUTH_EVENT_TYPES.USER_DELETED;
  private readonly logger = new Logger(UserDeletedHandler.name);

  constructor(
    private readonly repository: NotificationsRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async handle(payload: UserDeletedPayload, meta: MessageMeta): Promise<void> {
    if (!payload?.userId) {
      this.logger.warn(`auth.user.deleted without userId [${meta.eventId}] — ignored`);
      return;
    }
    const erased = await this.repository.eraseUser(payload.userId, payload.email || null);
    this.logger.log(`Erased user ${payload.userId}: ${erased.notifications} notifications [${meta.eventId}]`);

    // Only shown by operations-service: a lost report must not undo or repeat the erase.
    try {
      await this.events.publish(
        OPS_EVENT_TYPES.USER_ERASED,
        userErasedPayload('notification', payload.userId, { ...erased }),
      );
    } catch (err) {
      this.logger.error(
        `Erasure report of ${payload.userId} not sent: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
