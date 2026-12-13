import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import amqp from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { EXCHANGES, settleMessage } from '@ssz/contracts';
import type { AppConfig } from '../../config/configuration.js';
import { PrismaService } from '../database/prisma.service.js';
import { SchoolInvitationSentHandler } from '../../modules/notifications/handlers/school-invitation-sent.handler.js';
import { TutoringInvitationSentHandler } from '../../modules/notifications/handlers/tutoring-invitation-sent.handler.js';
import { TeacherProfileChangedHandler } from '../../modules/notifications/handlers/teacher-profile-changed.handler.js';
import { EnrollmentRequestHandler } from '../../modules/notifications/handlers/enrollment-request.handler.js';
import { EnrollmentApprovedHandler } from '../../modules/notifications/handlers/enrollment-approved.handler.js';
import { EnrollmentRejectedHandler } from '../../modules/notifications/handlers/enrollment-rejected.handler.js';
import { PlacementReviewReadyHandler } from '../../modules/notifications/handlers/placement-review-ready.handler.js';
import { GroupAssignedHandler } from '../../modules/notifications/handlers/group-assigned.handler.js';
import { StudentNudgedHandler } from '../../modules/notifications/handlers/student-nudged.handler.js';
import {
  SchoolSuspendedHandler,
  SchoolClosedHandler,
  SchoolRestoredHandler,
  SchoolPurgeReminderHandler,
} from '../../modules/notifications/handlers/school-lifecycle.handlers.js';
import type { IMessageHandler } from './message-handler.interface.js';

const QUEUE = 'notification-service.organization';

@Injectable()
export class OrganizationConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrganizationConsumerService.name);
  private connection: ReturnType<typeof amqp.connect> | null = null;
  private channelWrapper: ReturnType<ReturnType<typeof amqp.connect>['createChannel']> | null = null;

  private readonly handlers: IMessageHandler<any>[];

  constructor(
    private readonly config: ConfigService<AppConfig>,
    private readonly prisma: PrismaService,
    private readonly schoolInvitationSentHandler: SchoolInvitationSentHandler,
    private readonly tutoringInvitationSentHandler: TutoringInvitationSentHandler,
    private readonly teacherProfileChangedHandler: TeacherProfileChangedHandler,
    private readonly enrollmentRequestHandler: EnrollmentRequestHandler,
    private readonly enrollmentApprovedHandler: EnrollmentApprovedHandler,
    private readonly enrollmentRejectedHandler: EnrollmentRejectedHandler,
    private readonly placementReviewReadyHandler: PlacementReviewReadyHandler,
    private readonly groupAssignedHandler: GroupAssignedHandler,
    private readonly studentNudgedHandler: StudentNudgedHandler,
    private readonly schoolSuspendedHandler: SchoolSuspendedHandler,
    private readonly schoolClosedHandler: SchoolClosedHandler,
    private readonly schoolRestoredHandler: SchoolRestoredHandler,
    private readonly schoolPurgeReminderHandler: SchoolPurgeReminderHandler,
  ) {
    this.handlers = [
      schoolInvitationSentHandler,
      tutoringInvitationSentHandler,
      teacherProfileChangedHandler,
      enrollmentRequestHandler,
      enrollmentApprovedHandler,
      enrollmentRejectedHandler,
      placementReviewReadyHandler,
      groupAssignedHandler,
      studentNudgedHandler,
      schoolSuspendedHandler,
      schoolClosedHandler,
      schoolRestoredHandler,
      schoolPurgeReminderHandler,
    ];
  }

  onModuleInit(): void {
    const url = this.config.get<AppConfig['rabbitmq']>('rabbitmq')?.url;
    if (!url) {
      this.logger.warn('RABBITMQ_URL not configured — OrganizationConsumerService disabled');
      return;
    }

    this.connection = amqp.connect([url]);
    this.connection.on('connect', () => this.logger.log('OrganizationConsumerService connected'));
    this.connection.on('disconnect', ({ err }: { err?: Error }) =>
      this.logger.warn(`OrganizationConsumerService disconnected: ${err?.message ?? 'unknown'}`),
    );

    this.channelWrapper = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        await channel.assertExchange(EXCHANGES.ORGANIZATION, 'topic', { durable: true });
        await channel.assertQueue(QUEUE, { durable: true });
        for (const handler of this.handlers) {
          await channel.bindQueue(QUEUE, EXCHANGES.ORGANIZATION, handler.routingKey);
        }
        await channel.consume(QUEUE, (msg) => this.handleMessage(channel, msg));
        this.logger.log(`OrganizationConsumerService listening on queue "${QUEUE}"`);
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

    let envelope: { eventId?: string; eventType?: string; occurredAt?: string; source?: string; payload?: unknown };
    try {
      envelope = JSON.parse(msg.content.toString()) as typeof envelope;
    } catch {
      settleMessage(channel, msg, 'drop', this.logger);
      return;
    }

    const { eventId, eventType, occurredAt, source, payload } = envelope;
    if (!eventId || !eventType) { settleMessage(channel, msg, 'drop', this.logger); return; }

    try {
      const alreadyProcessed = await this.prisma.processedEvent
        .findUnique({ where: { eventId } })
        .then((r) => !!r)
        .catch(() => false);
      if (alreadyProcessed) { settleMessage(channel, msg, 'ack', this.logger); return; }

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
      const redelivered = msg.fields.redelivered;
      this.logger.error(`Failed "${eventType}" [${eventId}]: ${String(err)}`);
      settleMessage(channel, msg, redelivered ? 'drop' : 'requeue', this.logger);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.channelWrapper?.close();
    await this.connection?.close();
  }
}
