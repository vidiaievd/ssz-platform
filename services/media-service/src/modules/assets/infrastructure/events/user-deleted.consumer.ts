import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import type { UserDeletedPayload } from '@ssz/contracts';
import { AUTH_EVENT_TYPES, EXCHANGES, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../../../config/configuration.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { EraseOwnerAssetsCommand } from '../../application/commands/erase-owner-assets/erase-owner-assets.command.js';

const QUEUE = 'media-service.auth.user-deleted';
const ROUTING_KEY = AUTH_EVENT_TYPES.USER_DELETED;

interface EventEnvelope {
  eventId?: string;
  payload?: Partial<UserDeletedPayload>;
}

/**
 * VoxOrd plan 07, step 3d: the account's 30-day grace is over and auth has erased it.
 * Its own queue — the shared `media-service` queue is bound to the media exchange only.
 */
@Injectable()
export class UserDeletedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UserDeletedConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly prisma: PrismaService,
    private readonly commandBus: CommandBus,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — UserDeletedConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('RabbitMQ consumer connected (auth.user.deleted)'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`RabbitMQ consumer disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGES.AUTH, 'topic', { durable: true });
        await channel.assertQueue(QUEUE, { durable: true });
        await channel.bindQueue(QUEUE, EXCHANGES.AUTH, ROUTING_KEY);
        await channel.prefetch(1);
        await channel.consume(QUEUE, (msg) => this.handleMessage(channel, msg));
        this.logger.log(`Consumer ready — queue "${QUEUE}" bound to "${EXCHANGES.AUTH}/${ROUTING_KEY}"`);
      },
    });
    // Without a listener an 'error' from the channel (a setup failing while the broker
    // restarts) is an unhandled event and takes the whole process down.
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  private async handleMessage(channel: ConfirmChannel, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return;

    let envelope: EventEnvelope;
    try {
      envelope = JSON.parse(msg.content.toString()) as EventEnvelope;
    } catch {
      this.logger.error('Failed to parse auth.user.deleted — dropped');
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    const eventId = envelope.eventId;
    const userId = envelope.payload?.userId;
    if (!eventId || !userId) {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      const existing = await this.prisma.processedEvent.findUnique({ where: { eventId } });
      if (existing) {
        settleMessage(channel, msg, 'ack', this.logger);
        return;
      }

      await this.commandBus.execute(new EraseOwnerAssetsCommand(userId));

      // Auth's `eventType` is its C# type name; the routing key is the event's name.
      await this.prisma.processedEvent.create({ data: { eventId, eventType: ROUTING_KEY } });
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      // One retry; the erase is idempotent and picks up the assets a failed storage call kept.
      this.logger.error(
        `Failed to erase user ${userId} [${eventId}]: ${err instanceof Error ? err.message : String(err)}`,
      );
      settleMessage(channel, msg, msg.fields.redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
