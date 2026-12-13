import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { OPS_EVENT_TYPES, OPS_JOBS, OPS_REPORT_EXCHANGES, type OpsJobService, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../../../config/configuration.js';
import { RecordJobRunCommand, type RecordJobRunResult } from '../../application/commands/record-job-run.command.js';

interface Envelope {
  eventId?: string;
  payload?: unknown;
}

export const JOB_REPORTED_QUEUE = 'operations-service.ops.job-reported';

/** Services that report jobs over the broker: every key of `OPS_JOBS` but this service itself. */
export const REPORTING_SERVICES = (Object.keys(OPS_JOBS) as OpsJobService[]).filter((s) => s !== 'operations');

/** The reporting service by the exchange a report came on; null for any other exchange. */
export function jobServiceOfExchange(exchange: string): OpsJobService | null {
  return REPORTING_SERVICES.find((service) => OPS_REPORT_EXCHANGES[service] === exchange) ?? null;
}

/**
 * `ops.job.reported` from the reporting services' own exchanges (plan 96, step 17), one queue bound on each.
 * A repeat of a run is stored once (unique service + runId), so no processed-events row.
 */
@Injectable()
export class JobReportedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobReportedConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly commandBus: CommandBus,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — JobReportedConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`JobReportedConsumer disconnected: ${err?.message ?? 'unknown'}`),
    );
    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertQueue(JOB_REPORTED_QUEUE, { durable: true });
        for (const service of REPORTING_SERVICES) {
          const exchange = OPS_REPORT_EXCHANGES[service];
          await channel.assertExchange(exchange, 'topic', { durable: true });
          await channel.bindQueue(JOB_REPORTED_QUEUE, exchange, OPS_EVENT_TYPES.JOB_REPORTED);
        }
        await channel.prefetch(10);
        await channel.consume(JOB_REPORTED_QUEUE, (msg) => void this.handle(channel, msg));
        this.logger.log(`JobReportedConsumer listening on "${JOB_REPORTED_QUEUE}"`);
      },
    });
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  async handle(channel: Pick<ConfirmChannel, 'ack' | 'nack'>, msg: ConsumeMessage | null): Promise<void> {
    if (!msg) return;

    const service = jobServiceOfExchange(msg.fields.exchange);
    let envelope: Envelope;
    try {
      envelope = JSON.parse(msg.content.toString()) as Envelope;
    } catch {
      this.logger.error(`Malformed ops.job.reported from "${msg.fields.exchange}" — dropped`);
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }
    if (!service) {
      this.logger.error(`ops.job.reported from unknown exchange "${msg.fields.exchange}" — dropped`);
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      const result: RecordJobRunResult = await this.commandBus.execute(
        new RecordJobRunCommand(service, envelope.payload),
      );
      if (result === 'malformed') {
        this.logger.error(`ops.job.reported [${envelope.eventId ?? '?'}] is not a known job report of ${service} — dropped`);
        settleMessage(channel, msg, 'drop', this.logger);
        return;
      }
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      this.logger.error(
        `Failed to record a job report [${envelope.eventId ?? '?'}] of ${service}: ${err instanceof Error ? err.message : String(err)}`,
      );
      settleMessage(channel, msg, msg.fields.redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
