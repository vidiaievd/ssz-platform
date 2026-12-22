import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { CONTENT_EVENT_TYPES, EXCHANGES, readAddressChange, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../../config/configuration.js';
import {
  ATOM_ADDRESS_BOOK,
  type IAtomAddressBook,
} from '../../srs/domain/repositories/atom-address-book.interface.js';

const QUEUE = 'learning-service.atom-address-changed';
const ROUTING_KEY = CONTENT_EVENT_TYPES.GRAMMAR_ATOM_ADDRESS_CHANGED;
const RETRY_DELAY_MS = 5_000;

/**
 * A grammar atom answers under another id (plan 101, Р5): the learners' cards and flags follow it,
 * and the alias catches what still arrives under the old one — see `PrismaAtomAddressBook`.
 *
 * A failure is retried until it passes, never dropped: a lost change leaves the memory on an id
 * nothing asks about, with no error anywhere. The queue carries nothing else, so waiting on one
 * message holds up only later changes of address, which must come after it anyway.
 */
@Injectable()
export class AtomAddressChangedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AtomAddressChangedConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null =
    null;

  constructor(
    @Inject(ATOM_ADDRESS_BOOK) private readonly addresses: IAtomAddressBook,
    private readonly config: ConfigService<AppConfig>,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — AtomAddressChangedConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('AtomAddressChangedConsumer connected'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`AtomAddressChangedConsumer disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGES.CONTENT, 'topic', { durable: true });
        await channel.assertQueue(QUEUE, { durable: true });
        await channel.bindQueue(QUEUE, EXCHANGES.CONTENT, ROUTING_KEY);
        await channel.prefetch(1);
        await channel.consume(QUEUE, (msg) => {
          if (msg) void this.handleMessage(channel, msg);
        });
        this.logger.log(`AtomAddressChangedConsumer listening on "${QUEUE}"`);
      },
    });
    // Without a listener an 'error' from the channel (a setup failing while the broker
    // restarts) is an unhandled event and takes the whole process down.
    this.channelWrapper.on('error', (err: unknown) =>
      this.logger.error(`RabbitMQ channel error: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  async handleMessage(
    channel: Pick<ConfirmChannel, 'ack' | 'nack'>,
    msg: ConsumeMessage,
    retryDelayMs = RETRY_DELAY_MS,
  ): Promise<void> {
    let envelope: { eventId?: unknown; payload?: unknown } | null;
    try {
      envelope = JSON.parse(msg.content.toString()) as typeof envelope;
    } catch {
      envelope = null;
    }
    const eventId = envelope?.eventId;
    const change = readAddressChange(envelope?.payload);
    if (typeof eventId !== 'string' || eventId.length === 0 || !change) {
      this.logger.error(`${ROUTING_KEY} [${String(eventId)}] is malformed — discarding`);
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      const result = await this.addresses.apply({ eventId, eventType: ROUTING_KEY }, change);
      this.logger.log(
        `Atom ${change.from} → ${change.to ?? 'itself'} (${change.reason}): ` +
          (result
            ? `${result.moved} card(s) moved, ${result.merged} merged, ${result.restored} restored`
            : 'applied before'),
      );
      settleMessage(channel, msg, 'ack', this.logger);
    } catch (err) {
      this.logger.error(
        `Error handling ${ROUTING_KEY} [${eventId}], will retry: ${err instanceof Error ? err.message : String(err)}`,
      );
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      settleMessage(channel, msg, 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
