import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { AUTH_EVENT_TYPES, EXCHANGES, type UserDeletedPayload, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../../../config/configuration.js';
import { EraseUserDataExportsCommand } from '../../application/commands/erase-user-data-exports.command.js';

interface Envelope {
  eventId?: string;
  payload?: Partial<UserDeletedPayload>;
}

export const USER_DELETED_QUEUE = 'operations-service.auth.user-deleted';

/**
 * `auth.user.deleted` (plan 96, step 15): the account's export requests go, a running one included. No
 * processed-events row: deleting what is already gone is harmless. The erasure ledger (step 16) has its own
 * queue on the same event.
 */
@Injectable()
export class UserDeletedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UserDeletedConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly commandBus: CommandBus,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — UserDeletedConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('UserDeletedConsumer connected'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`UserDeletedConsumer disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGES.AUTH!, 'topic', { durable: true });
        await channel.assertQueue(USER_DELETED_QUEUE, { durable: true });
        await channel.bindQueue(USER_DELETED_QUEUE, EXCHANGES.AUTH!, AUTH_EVENT_TYPES.USER_DELETED);
        await channel.prefetch(1);
        await channel.consume(USER_DELETED_QUEUE, (msg) => void this.handle(channel, msg));
        this.logger.log(`UserDeletedConsumer listening on "${USER_DELETED_QUEUE}"`);
      },
    });
    // Without a listener an 'error' from the channel (a setup failing while the broker restarts) is an
    // unhandled event and takes the whole process down.
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  async handle(channel: Pick<ConfirmChannel, 'ack' | 'nack'>, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return;

    let envelope: Envelope;
    try {
      envelope = JSON.parse(msg.content.toString()) as Envelope;
    } catch {
      this.logger.error('Malformed message — dropped');
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }
    const userId = envelope.payload?.userId;
    if (typeof userId !== 'string' || !userId) {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      await this.commandBus.execute(new EraseUserDataExportsCommand(userId));
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      this.logger.error(
        `Failed to erase exports of ${userId} [${envelope.eventId ?? '?'}]: ${err instanceof Error ? err.message : String(err)}`,
      );
      // One retry; deleting twice is harmless.
      settleMessage(channel, msg, msg.fields.redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
