import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EXCHANGES, OPS_EVENT_TYPES, userErasedPayload, type BaseEvent, type UserErasedPayload } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { ErasedLearnerData, IDeletedUserEraser } from '../../application/ports/deleted-user-eraser.port.js';

/**
 * The tables here are the ones `UserDataExportPrismaReader` exports (plan 96, step 14) — keep the two in step.
 * The erasure report `ops.user.erased` (plan 96, step 16) goes into the outbox in the same transaction:
 * operations-service hears of the erase exactly when it committed.
 */
@Injectable()
export class DeletedUserPrismaEraser implements IDeletedUserEraser {
  constructor(private readonly prisma: PrismaService) {}

  async erase(userId: string): Promise<ErasedLearnerData> {
    return this.prisma.$transaction(async (tx) => {
      // The role goes with the id: alone it says nothing, beside a school payer it narrows.
      const calls = await tx.aiCall.updateMany({
        where: { actorUserId: userId },
        data: { actorUserId: null, actorRole: null },
      });
      // The reason is the learner's own words.
      const feedback = await tx.assistFeedback.deleteMany({ where: { userId } });
      // A snapshot subscription-service sends on closing the account may land after this and
      // bring the cache row back; it names nothing subscription-service does not keep.
      const entitlements = await tx.aiPayerEntitlements.deleteMany({ where: { payerType: 'user', payerId: userId } });
      const policies = await tx.aiPayerPolicy.deleteMany({ where: { payerType: 'user', payerId: userId } });

      const now = new Date();
      const event: BaseEvent<UserErasedPayload> = {
        eventId: randomUUID(),
        eventType: OPS_EVENT_TYPES.USER_ERASED,
        eventVersion: '1.0',
        occurredAt: now.toISOString(),
        source: 'ai-service',
        payload: userErasedPayload(
          'ai',
          userId,
          {
            ai_calls_unlinked: calls.count,
            assist_feedback: feedback.count,
            ai_payer_entitlements: entitlements.count,
            ai_payer_policies: policies.count,
          },
          now,
        ),
      };
      await tx.outbox.create({
        data: {
          id: randomUUID(),
          eventId: event.eventId,
          eventType: event.eventType,
          exchange: EXCHANGES.AI!,
          routingKey: event.eventType,
          payload: JSON.stringify(event),
          correlationId: null,
          occurredAt: now,
        },
      });

      return {
        callsUnlinked: calls.count,
        feedback: feedback.count,
        payerRows: entitlements.count + policies.count,
      };
    });
  }
}
