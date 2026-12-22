import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import {
  aliasIdsOf,
  currentTargets,
  EXCHANGES,
  LEARNING_EVENT_TYPES,
  settleMessage,
} from '@ssz/contracts';
import type { AttemptRatedPayload, BaseEvent } from '@ssz/contracts';
import type { AppConfig } from '../../../config/configuration.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { AtomEvidenceCreateManyInput } from '../../../../generated/prisma/models/AtomEvidence.js';
import { AtomAddressBook } from '../../grammar-atoms/atom-address.book.js';
import { SkillMasteryProjector } from '../mastery/skill-mastery.projector.js';

/** Ratings of an atom's own card rather than of an exercise (plans 21, 63 phase 5, 86 step 8.3). */
const ATOM_CARD_TYPES = new Set(['VOCABULARY_WORD', 'GRAMMAR_ATOM', 'SOUND_ATOM']);

const PROCESSOR_ID = 'attempt-evidence';
const QUEUE = 'analytics-service.metrics.attempt-evidence';
const EXCHANGE = EXCHANGES.LEARNING;
const BINDING_KEY = LEARNING_EVENT_TYPES.ATTEMPT_RATED;

/**
 * Records every attempt that moved an SRS card, with the *form* of the answer next
 * to the rating it produced (plan 36 §A.1).
 *
 * The ceilings the evidence scale puts on ratings are a judgement, not a
 * measurement, and the only way to later tell "the scale works" from "the scale
 * broke the schedule" is to hold rows from before the ceilings existed. So this
 * consumer ships ahead of the scale and writes `ratingApplied` unclamped.
 *
 * The learner's answer is never stored: correct-or-not is enough to calibrate.
 */
@Injectable()
export class AttemptEvidenceConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AttemptEvidenceConsumer.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly prisma: PrismaService,
    private readonly mastery: SkillMasteryProjector,
    private readonly addresses: AtomAddressBook,
  ) {}

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — AttemptEvidenceConsumer disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('AttemptEvidenceConsumer connected'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`AttemptEvidenceConsumer disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
        await channel.assertQueue(QUEUE, { durable: true });
        await channel.bindQueue(QUEUE, EXCHANGE, BINDING_KEY);
        // One message at a time, and this is not a throughput setting — it is what makes
        // the mastery fold correct. A gap-by-gap exercise publishes one event per gap
        // within a few milliseconds; without a prefetch limit the broker hands over the
        // whole burst at once, several folds read the same profile row before any of them
        // writes, and the last write wins. Found live: 14 attempts recorded, 12 counted.
        await channel.prefetch(1);
        await channel.consume(QUEUE, (msg) => this.handleMessage(channel, msg));
        this.logger.log(`AttemptEvidenceConsumer listening on queue "${QUEUE}"`);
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

    let envelope: BaseEvent<unknown>;
    try {
      envelope = JSON.parse(msg.content.toString()) as BaseEvent<unknown>;
    } catch {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    const { eventId, eventType } = envelope;
    if (!eventId || !eventType) {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    try {
      const alreadyProcessed = await this.prisma.processedEvent.findUnique({
        where: { eventId_processorId: { eventId, processorId: PROCESSOR_ID } },
      });
      if (alreadyProcessed) {
        settleMessage(channel, msg, 'ack', this.logger);
        return;
      }

      const payload = envelope.payload as AttemptRatedPayload;
      // The day the work was done, not the day it arrived: an attempt worked on a phone
      // offline reaches this queue when the phone syncs (VoxOrd offline plan, B4). Already
      // bounded by the engine, which dated it; the envelope stands in for older events.
      const occurredAt = payload.attemptedAt ?? envelope.occurredAt;
      await this.record(eventId, payload, occurredAt);
      await this.recordAtoms(eventId, payload, occurredAt);
      // Inside the same idempotency guard as the record above, and that is the point: the
      // record is append-only and survives a double delivery, while the profile is a
      // running average that a replayed attempt would quietly move (plan 55 §5.1).
      await this.mastery.apply(payload, occurredAt);

      await this.prisma.processedEvent.create({
        data: { eventId, processorId: PROCESSOR_ID, eventType },
      });
      settleMessage(channel, msg, 'ack', this.logger);
      this.logger.debug(`AttemptEvidenceConsumer: processed "${eventType}" [${eventId}]`);
    } catch (err) {
      const redelivered = msg.fields.redelivered;
      this.logger.error(
        `AttemptEvidenceConsumer: failed "${eventType}" [${eventId}]: ${String(err)} — ${redelivered ? 'discarding' : 'requeueing'}`,
      );
      settleMessage(channel, msg, redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  private async record(
    eventId: string,
    p: AttemptRatedPayload,
    occurredAt: string,
  ): Promise<void> {
    // A word coming back through the fan-out is not an attempt at an exercise, and this
    // table's rows are counted as attempts in five places (plan 63 phase 3). It belongs
    // in `atom_evidence` and nowhere else. So does a sound family's card (plan 86, step 8.3).
    if (ATOM_CARD_TYPES.has(p.contentType ?? '')) return;

    const form = p.answerForm ?? null;

    // `create` guarded by the unique eventId rather than an upsert: a redelivery is
    // the same observation arriving twice, and the second one has nothing to update.
    await this.prisma.attemptEvidence.createMany({
      data: [
        {
          eventId,
          userId: p.userId,
          exerciseId: p.exerciseId,
          templateCode: p.templateCode ?? null,
          answerMode: form?.mode ?? null,
          bankSize: form?.bankSize ?? null,
          wordsConsumed: form?.wordsConsumed ?? null,
          score: Math.round(p.score),
          passed: p.passed ?? null,
          attemptOrdinal: p.attemptOrdinal,
          daysSinceLastReview: p.daysSinceLastReview ?? null,
          gapPosition: p.gapPosition ?? null,
          gapCount: p.gapCount ?? null,
          ratingApplied: p.ratingApplied,
          // `null` on the event becomes an empty column: the list is not nullable, and
          // "nobody said" and "said nothing counts" are both rows the profile skips.
          skills: p.skills ?? [],
          focus: p.focus ?? [],
          stabilityAfter: p.stabilityAfter ?? null,
          // Kept apart from the score on purpose: what was answered and where it was
          // answered are different questions, and only the second can say whether a
          // group's homework and its classwork tell the same story (plan 57 §7).
          workContext: p.workContext ?? null,
          groupId: p.groupId ?? null,
          containerId: p.containerId ?? null,
          lessonId: p.lessonId ?? null,
          evidenceLowered: p.evidenceLowered ?? null,
          reviewedBy: p.reviewedBy === 'ai' ? 'ai' : null,
          occurredAt: new Date(occurredAt),
          modality: p.modality ?? null,
          recordedOffline: p.recordedOffline === true,
        },
      ],
      skipDuplicates: true,
    });
  }

  /**
   * The same rating, recorded once per atom it is evidence about (plan 63 phase 3).
   *
   * Nothing is written for a rating nobody addressed, which is most of the catalogue —
   * and that absence is the honest answer to "what does this learner know about this
   * fact": nobody has said which fact it was about.
   *
   * `skipDuplicates` over the (event, atom) pair rather than over the event: one rating
   * legitimately writes several rows here, and a redelivery has to collide with each of
   * them individually.
   */
  private async recordAtoms(
    eventId: string,
    p: AttemptRatedPayload,
    occurredAt: string,
  ): Promise<void> {
    if (!p.targets || p.targets.length === 0) return;
    // A rating that waited in the queue may name an id its atom has left since (plan 101, step 16).
    const targets = currentTargets(
      p.targets,
      await this.addresses.aliasesOf(aliasIdsOf(p.targets)),
    );

    // The same atom addressed twice in one item is one observation, not two: a gap that
    // names a word as focus and again as context would otherwise rate it twice, and the
    // unique index would reject the second write and take the whole batch with it.
    const seen = new Set<string>();
    const rows: AtomEvidenceCreateManyInput[] = [];
    for (const target of targets) {
      const key = `${target.atomType}:${target.atomId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({
        eventId,
        userId: p.userId,
        exerciseId: p.exerciseId,
        atomType: target.atomType,
        atomId: target.atomId,
        courseAtomId: target.courseAtomId ?? null,
        role: target.role ?? null,
        itemKey: p.itemKey ?? null,
        contentType: p.contentType ?? null,
        modality: p.modality ?? null,
        ratingApplied: p.ratingApplied,
        score: Math.round(p.score),
        passed: p.passed ?? null,
        stabilityAfter: p.stabilityAfter ?? null,
        containerId: p.containerId ?? null,
        groupId: p.groupId ?? null,
        workContext: p.workContext ?? null,
        occurredAt: new Date(occurredAt),
      });
    }

    await this.prisma.atomEvidence.createMany({ data: rows, skipDuplicates: true });
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
