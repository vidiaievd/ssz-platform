import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import {
  OPS_EVENT_TYPES,
  OPS_REPORT_EXCHANGES,
  USER_DATA_SERVICES,
  type UserDataService,
  settleMessage,
} from '@ssz/contracts';
import type { AppConfig } from '../../../../config/configuration.js';
import { RecordErasureReportCommand } from '../../application/commands/record-erasure-report.command.js';
import type { RecordErasureReportResult } from '../../application/commands/record-erasure-report.handler.js';

interface Envelope {
  eventId?: string;
  payload?: unknown;
}

export const USER_ERASED_QUEUE = 'operations-service.ops.user-erased';

/** The service a report came from, by the exchange it was published on; null for any other exchange. */
export function serviceOfExchange(exchange: string): UserDataService | null {
  return USER_DATA_SERVICES.find((service) => OPS_REPORT_EXCHANGES[service] === exchange) ?? null;
}

/**
 * `ops.user.erased` from the twelve services' own exchanges (plan 96, step 16), one queue bound on each.
 * The service is the exchange's — a payload naming another one is dropped. Idempotent by `eventId`.
 */
@Injectable()
export class UserErasedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UserErasedConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly commandBus: CommandBus,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — UserErasedConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`UserErasedConsumer disconnected: ${err?.message ?? 'unknown'}`),
    );
    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertQueue(USER_ERASED_QUEUE, { durable: true });
        for (const service of USER_DATA_SERVICES) {
          const exchange = OPS_REPORT_EXCHANGES[service];
          await channel.assertExchange(exchange, 'topic', { durable: true });
          await channel.bindQueue(USER_ERASED_QUEUE, exchange, OPS_EVENT_TYPES.USER_ERASED);
        }
        await channel.prefetch(1);
        await channel.consume(USER_ERASED_QUEUE, (msg) => void this.handle(channel, msg));
        this.logger.log(`UserErasedConsumer listening on "${USER_ERASED_QUEUE}"`);
      },
    });
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  async handle(channel: Pick<ConfirmChannel, 'ack' | 'nack'>, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return;

    const service = serviceOfExchange(msg.fields.exchange);
    let envelope: Envelope;
    try {
      envelope = JSON.parse(msg.content.toString()) as Envelope;
    } catch {
      this.logger.error(`Malformed ops.user.erased from "${msg.fields.exchange}" — dropped`);
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }
    if (!service || typeof envelope.eventId !== 'string' || !envelope.eventId) {
      this.logger.error(`ops.user.erased without a known service or eventId ("${msg.fields.exchange}") — dropped`);
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      const result: RecordErasureReportResult = await this.commandBus.execute(
        new RecordErasureReportCommand(envelope.eventId, service, envelope.payload),
      );
      if (result === 'malformed') {
        this.logger.error(`ops.user.erased [${envelope.eventId}] is not a report of ${service} — dropped`);
        settleMessage(channel, msg, 'drop', this.logger);
        return;
      }
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      this.logger.error(
        `Failed to record the erasure report [${envelope.eventId}] of ${service}: ${err instanceof Error ? err.message : String(err)}`,
      );
      settleMessage(channel, msg, msg.fields.redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
