import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { EXCHANGES, EXERCISE_ENGINE_EVENT_TYPES, settleMessage } from '@ssz/contracts';
import type { BaseEvent } from '@ssz/contracts';
import type { AppConfig } from '../../../config/configuration.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { advisoryFoldOf, type AdvisoryFold } from '../domain/advisory-agreement.js';

const PROCESSOR_ID = 'ai-advisory-agreement-daily';
const QUEUE = 'analytics-service.ai-advisory-agreement';
const EXCHANGE = EXCHANGES.EXERCISE_ENGINE;
const REQUESTED = EXERCISE_ENGINE_EVENT_TYPES.ATTEMPT_ADVISORY_REQUESTED;
const COMPLETED = EXERCISE_ENGINE_EVENT_TYPES.ATTEMPT_COMPLETED;

/**
 * Folds advisory reviews of self-study work into `ai_advisory_agreement_daily` (plan 91, 1.8-91,
 * step 5): each request, and each learner's rating of such work beside the model's suggestion.
 *
 * The queue takes every `attempt.completed` — only a self-rating of work a review was asked for
 * (`advisoryRequested`) is written; the rest is acked without touching the database. Marker and
 * increment share a transaction, one message at a time, as in the other folds.
 */
@Injectable()
export class AdvisoryAgreementConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AdvisoryAgreementConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — AdvisoryAgreementConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('AdvisoryAgreementConsumer connected'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`AdvisoryAgreementConsumer disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
        await channel.assertQueue(QUEUE, { durable: true });
        await channel.bindQueue(QUEUE, EXCHANGE, REQUESTED);
        await channel.bindQueue(QUEUE, EXCHANGE, COMPLETED);
        await channel.prefetch(1);
        await channel.consume(QUEUE, (msg) => this.handleMessage(channel, msg));
        this.logger.log(`AdvisoryAgreementConsumer listening on queue "${QUEUE}"`);
      },
    });
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  async handleMessage(channel: ConfirmChannel, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return;

    let envelope: BaseEvent<unknown>;
    try {
      envelope = JSON.parse(msg.content.toString()) as BaseEvent<unknown>;
    } catch {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    const routingKey = msg.fields.routingKey;
    const fold = advisoryFoldOf(routingKey, envelope.payload);
    if (fold === null) {
      // Most completions are not advisory ratings — nothing to count, nothing wrong.
      if (routingKey === REQUESTED) {
        this.logger.warn(`AdvisoryAgreementConsumer: discarding malformed "${routingKey}" [${envelope.eventId}]`);
        settleMessage(channel, msg, 'drop', this.logger);
      } else {
        settleMessage(channel, msg, 'ack', this.logger);
      }
      return;
    }
    if (!envelope.eventId) {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      await this.fold(envelope.eventId, envelope.eventType ?? routingKey, fold);
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      const redelivered = msg.fields.redelivered;
      this.logger.error(
        `AdvisoryAgreementConsumer: failed [${envelope.eventId}]: ${String(err)} — ${redelivered ? 'discarding' : 'requeueing'}`,
      );
      settleMessage(channel, msg, redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  /** False when this event was folded before. */
  private async fold(eventId: string, eventType: string, f: AdvisoryFold): Promise<boolean> {
    const requested = f.column === 'requested' ? 1 : 0;
    const rated = f.column === 'rated' ? 1 : 0;

    return this.prisma.$transaction(async (tx) => {
      const marked = await tx.processedEvent.createMany({
        data: [{ eventId, processorId: PROCESSOR_ID, eventType }],
        skipDuplicates: true,
      });
      if (marked.count === 0) return false;

      await tx.$executeRaw`
        INSERT INTO ai_advisory_agreement_daily (
          id, day, template_code, model_id, prompt_version, suggested_rating, chosen_rating,
          requested, rated, updated_at
        ) VALUES (
          gen_random_uuid()::text, ${f.day}::date, ${f.templateCode}, ${f.modelId}, ${f.promptVersion},
          ${f.suggestedRating}, ${f.chosenRating}, ${requested}, ${rated}, now()
        )
        ON CONFLICT (day, template_code, model_id, prompt_version, suggested_rating, chosen_rating)
        DO UPDATE SET
          requested  = ai_advisory_agreement_daily.requested + EXCLUDED.requested,
          rated      = ai_advisory_agreement_daily.rated + EXCLUDED.rated,
          updated_at = now()
      `;
      return true;
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
