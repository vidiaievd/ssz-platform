import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { AUTH_EVENT_TYPES, EXCHANGES } from '@ssz/contracts';
import type { BaseEvent } from '@ssz/contracts';
import type { AppConfig } from '../../../config/configuration.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';

// One durable queue per exchange so we don't miss events published to exchanges
// we weren't bound to yet. Each queue uses routing key '#' (wildcard — all events).
const QUEUE_PREFIX = 'analytics-service.archive';

const ALL_EXCHANGES = Object.values(EXCHANGES);

@Injectable()
export class ArchiveAllConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ArchiveAllConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;

    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — ArchiveAllConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('RabbitMQ archive consumer connected'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`RabbitMQ archive consumer disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        for (const exchange of ALL_EXCHANGES) {
          const queue = `${QUEUE_PREFIX}.${exchange}`;

          await channel.assertExchange(exchange, 'topic', { durable: true });
          await channel.assertQueue(queue, { durable: true });
          await channel.bindQueue(queue, exchange, '#');

          await channel.consume(queue, (msg) => this.handleMessage(channel, exchange, msg));
          this.logger.log(`Archiving exchange "${exchange}" via queue "${queue}"`);
        }
      },
    });
    // Without a listener an 'error' from the channel (a setup failing while the broker
    // restarts) is an unhandled event and takes the whole process down.
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  private async handleMessage(
    channel: ConfirmChannel,
    exchange: string,
    msg: ConsumeMessage | null,
  ): Promise<void> {
    if (!msg) return;

    let envelope: Partial<BaseEvent>;

    try {
      envelope = JSON.parse(msg.content.toString()) as Partial<BaseEvent>;
    } catch {
      this.logger.error(`Non-JSON message on ${exchange} — dead-lettering`);
      settle(channel, msg, 'drop', this.logger);
      return;
    }

    const { eventId, eventType, occurredAt, source, payload } = envelope;

    if (!eventId || !eventType) {
      this.logger.warn(`Message on ${exchange} missing eventId/eventType — discarding`);
      settle(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      // INSERT … ON CONFLICT DO NOTHING: a repeat of the eventId — even two copies handled at once
      // (no prefetch here) — is skipped in one statement. `upsert` reads, then inserts, and the
      // second copy failed the unique key and went round the queue (plan 91, 1.8-118).
      await this.prisma.eventArchive.createMany({
        data: [
          {
            eventId,
            eventType,
            exchange,
            routingKey: msg.fields.routingKey,
            source: source ?? 'unknown',
            payload: archivedPayload(msg.fields.routingKey, payload),
            occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
          },
        ],
        skipDuplicates: true,
      });

      settle(channel, msg, 'ack', this.logger);
      this.logger.debug(`Archived "${eventType}" [${eventId}] from ${exchange}`);
    } catch (err) {
      const redelivered = msg.fields.redelivered;
      this.logger.error(
        `Failed to archive "${eventType}" [${eventId}]: ${err instanceof Error ? err.message : String(err)} — ${redelivered ? 'discarding' : 'requeueing'}`,
      );
      settle(channel, msg, redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}

/**
 * The deletion event carries the address only so organization can drop invitations by it
 * (VoxOrd plan 07, step 3c); kept here it would outlive the account it announces the end of.
 */
export function archivedPayload(routingKey: string, payload: unknown): object {
  const p = (payload ?? {}) as Record<string, unknown>;
  if (routingKey !== AUTH_EVENT_TYPES.USER_DELETED) return p;
  const { email: _email, ...rest } = p;
  return rest;
}

/**
 * Acks or nacks a message, surviving a channel the broker already closed: the message goes back
 * to the queue by itself then, and the throw — from an un-awaited consume callback — was an
 * unhandled rejection that took the whole service down (plan 91, 1.8-118).
 */
export function settle(
  channel: Pick<ConfirmChannel, 'ack' | 'nack'>,
  msg: ConsumeMessage,
  how: 'ack' | 'requeue' | 'drop',
  logger: Pick<Logger, 'warn'>,
): void {
  try {
    if (how === 'ack') channel.ack(msg);
    else channel.nack(msg, false, how === 'requeue');
  } catch (err) {
    logger.warn(`Could not ${how} a message (the broker will redeliver it): ${err instanceof Error ? err.message : String(err)}`);
  }
}
