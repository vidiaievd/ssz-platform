import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { AUTH_EVENT_TYPES, EXCHANGES, type UserDeletedPayload, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../../../config/configuration.js';
import { OpenErasureCommand } from '../../application/commands/open-erasure.command.js';

interface Envelope {
  eventId?: string;
  /** auth's envelope (C#) names the time `occurredAt`; the platform convention is `timestamp`. */
  occurredAt?: string;
  timestamp?: string;
  payload?: Partial<UserDeletedPayload>;
}

export const ERASURE_USER_DELETED_QUEUE = 'operations-service.erasure.user-deleted';

/** The deletion's time from the envelope; now when the envelope carries none we can read. */
export function deletedAtOf(envelope: Envelope, now: Date): Date {
  const raw = envelope.occurredAt ?? envelope.timestamp;
  const at = typeof raw === 'string' ? new Date(raw) : null;
  return at && !Number.isNaN(at.getTime()) ? at : now;
}

/**
 * `auth.user.deleted` (plan 96, step 16) opens the user's row of the erasure ledger. A queue of its own,
 * apart from the export clean-up on the same event: one failing must not hold the other back. Opening is
 * an upsert, so no processed-events row.
 */
@Injectable()
export class ErasureUserDeletedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ErasureUserDeletedConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly commandBus: CommandBus,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — ErasureUserDeletedConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`ErasureUserDeletedConsumer disconnected: ${err?.message ?? 'unknown'}`),
    );
    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGES.AUTH!, 'topic', { durable: true });
        await channel.assertQueue(ERASURE_USER_DELETED_QUEUE, { durable: true });
        await channel.bindQueue(ERASURE_USER_DELETED_QUEUE, EXCHANGES.AUTH!, AUTH_EVENT_TYPES.USER_DELETED);
        await channel.prefetch(1);
        await channel.consume(ERASURE_USER_DELETED_QUEUE, (msg) => void this.handle(channel, msg));
        this.logger.log(`ErasureUserDeletedConsumer listening on "${ERASURE_USER_DELETED_QUEUE}"`);
      },
    });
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
      await this.commandBus.execute(new OpenErasureCommand(userId, deletedAtOf(envelope, new Date())));
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      this.logger.error(
        `Failed to open the erasure of ${userId} [${envelope.eventId ?? '?'}]: ${err instanceof Error ? err.message : String(err)}`,
      );
      settleMessage(channel, msg, msg.fields.redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
