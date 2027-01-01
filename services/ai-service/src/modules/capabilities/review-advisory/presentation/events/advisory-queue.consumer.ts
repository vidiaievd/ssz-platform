import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus, type ICommand } from '@nestjs/cqrs';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { EXCHANGES, EXERCISE_ENGINE_EVENT_TYPES, type ExerciseAttemptAdvisoryRequestedPayload, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../../../../config/configuration.js';
import type { AdvisoryReviewOutcome } from '../../application/advisory-writer.js';

/** Read by recognizers and `speech_review`, everything else by `review_advisory` (plan 104, К3). */
export const READ_ALOUD = 'read_aloud';

// One at a time: the learner's self-rating is open meanwhile, so nothing waits on this queue's
// speed, and a burst of hand-ins does not reach a provider together.
const PREFETCH = 1;

interface Envelope {
  eventId?: string;
  payload?: Partial<ExerciseAttemptAdvisoryRequestedPayload>;
}

export type AdvisoryRequest = Pick<ExerciseAttemptAdvisoryRequestedPayload, 'attemptId' | 'userId' | 'templateCode'>;

/**
 * A queue of `exercise.attempt.advisory_requested`: free-form work of a learner without a school
 * whose tariff has `ai.review_advisory`. Each advisory agent has a queue of its own and both get
 * every event, so each passes over the other's work: a live answer heard for minutes does not
 * hold up a written one.
 *
 * No processed-events table: the engine's advisory record is the guard — a second delivery
 * finds it settled (`ADVISORY_EXISTS`) and asks no model. A failure before any model call (the
 * engine unreachable) is retried once by redelivery; after the call the handler retries the write.
 */
@Injectable()
export abstract class AdvisoryQueueConsumer implements OnModuleInit, OnModuleDestroy {
  protected readonly logger = new Logger(this.constructor.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly commandBus: CommandBus,
  ) {}

  protected abstract readonly queue: string;
  /** What to run for the work; null when another agent reviews it. */
  protected abstract commandFor(request: AdvisoryRequest): ICommand | null;

  onModuleInit(): void {
    const name = this.constructor.name;
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn(`RABBITMQ_URL not configured — ${name} disabled; its advisory reviews are not made`);
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log(`${name} connected`));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`${name} disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGES.EXERCISE_ENGINE!, 'topic', { durable: true });
        await channel.assertQueue(this.queue, { durable: true });
        await channel.bindQueue(this.queue, EXCHANGES.EXERCISE_ENGINE!, EXERCISE_ENGINE_EVENT_TYPES.ATTEMPT_ADVISORY_REQUESTED);
        await channel.prefetch(PREFETCH);
        await channel.consume(this.queue, (msg) => void this.handle(channel, msg));
        this.logger.log(`${name} listening on "${this.queue}"`);
      },
    });
    // Without a listener an 'error' from the channel takes the whole process down.
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  /** Public for tests: one delivery, acked, dropped or requeued once. */
  async handle(channel: Pick<ConfirmChannel, 'ack' | 'nack'>, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return;

    let envelope: Envelope;
    let request: AdvisoryRequest;
    try {
      envelope = JSON.parse(msg.content.toString()) as Envelope;
      const p = envelope.payload;
      if (!p || typeof p.attemptId !== 'string' || typeof p.userId !== 'string' || typeof p.templateCode !== 'string') {
        throw new Error('no attemptId, userId or templateCode');
      }
      request = { attemptId: p.attemptId, userId: p.userId, templateCode: p.templateCode };
    } catch (err) {
      this.logger.error(`Malformed ${msg.fields.routingKey} — dropped: ${err instanceof Error ? err.message : String(err)}`);
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    const command = this.commandFor(request);
    if (command === null) {
      settleMessage(channel, msg, 'ack', this.logger);
      return;
    }

    try {
      const outcome = await this.commandBus.execute<ICommand, AdvisoryReviewOutcome>(command);
      this.logger.log(`Attempt ${request.attemptId} [${envelope.eventId ?? '?'}]: ${describeAdvisory(outcome)}`);
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      // Before any model call (the engine unreachable): one redelivery, then the learner rates alone.
      this.logger.error(`Advisory review of ${request.attemptId} failed: ${err instanceof Error ? err.message : String(err)}`);
      settleMessage(channel, msg, msg.fields.redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}

export function describeAdvisory(outcome: AdvisoryReviewOutcome): string {
  const call = (id: string | null) => (id ? ` (call ${id})` : '');
  switch (outcome.kind) {
    case 'skipped':
      return `advisory review skipped (${outcome.reason})`;
    case 'settled':
      return outcome.status === 'ready'
        ? `advisory review written, ${outcome.remarks} remark(s)${call(outcome.aiCallId)}`
        : `advisory ${outcome.status} (${outcome.cause}), the learner rates alone${call(outcome.aiCallId)}`;
    case 'refused_by_engine':
      return `advisory review refused by exercise-engine: ${outcome.code}${call(outcome.aiCallId)}`;
    case 'write_lost':
      return `advisory review lost, exercise-engine unreachable${call(outcome.aiCallId)}`;
  }
}
