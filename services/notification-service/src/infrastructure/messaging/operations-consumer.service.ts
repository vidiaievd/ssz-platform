import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { EXCHANGES, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../config/configuration.js';
import { PrismaService } from '../database/prisma.service.js';
import { DataExportReadyHandler } from '../../modules/notifications/handlers/data-export-ready.handler.js';
import type { IMessageHandler } from './message-handler.interface.js';

export const OPERATIONS_QUEUE = 'notification-service.operations';

/** Events of operations-service (plan 96): for now only «your data is ready». */
@Injectable()
export class OperationsConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OperationsConsumerService.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  private readonly handlers: IMessageHandler<any>[];

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly prisma: PrismaService,
    dataExportReadyHandler: DataExportReadyHandler,
  ) {
    this.handlers = [dataExportReadyHandler];
  }

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — OperationsConsumerService disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('OperationsConsumerService connected'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`OperationsConsumerService disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGES.OPERATIONS!, 'topic', { durable: true });
        await channel.assertQueue(OPERATIONS_QUEUE, { durable: true });
        for (const handler of this.handlers) {
          await channel.bindQueue(OPERATIONS_QUEUE, EXCHANGES.OPERATIONS!, handler.routingKey);
        }
        await channel.prefetch(1);
        await channel.consume(OPERATIONS_QUEUE, (msg) => void this.handleMessage(channel, msg));
        this.logger.log(`OperationsConsumerService listening on queue "${OPERATIONS_QUEUE}"`);
      },
    });
    // Without a listener an 'error' from the channel (a setup failing while the broker restarts) is an
    // unhandled event and takes the whole process down.
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  async handleMessage(channel: Pick<ConfirmChannel, 'ack' | 'nack'>, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return;

    let envelope: { eventId?: string; eventType?: string; occurredAt?: string; source?: string; payload?: unknown };
    try {
      envelope = JSON.parse(msg.content.toString()) as typeof envelope;
    } catch {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    const { eventId, eventType, occurredAt, source, payload } = envelope;
    if (!eventId || !eventType) {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      const alreadyProcessed = await this.prisma.processedEvent
        .findUnique({ where: { eventId } })
        .then((r) => !!r)
        .catch(() => false);
      if (alreadyProcessed) {
        settleMessage(channel, msg, 'ack', this.logger);
        return;
      }

      const handler = this.handlers.find((h) => h.routingKey === msg.fields.routingKey);
      if (handler) {
        await handler.handle(payload as any, {
          eventId,
          eventType,
          occurredAt: occurredAt ?? new Date().toISOString(),
          source: source ?? 'unknown',
        });
      }

      await this.prisma.processedEvent.create({ data: { eventId, eventType } });
      settleMessage(channel, msg, 'ack', this.logger);
      this.logger.debug(`Processed "${eventType}" [${eventId}]`);
    } catch (err) {
      this.logger.error(`Failed "${eventType}" [${eventId}]: ${String(err)}`);
      settleMessage(channel, msg, msg.fields.redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
