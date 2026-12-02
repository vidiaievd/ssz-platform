import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * What `DeletedUserPrismaEraser` touches: the ledger rows the user made or paid for (the eraser
 * keeps them and clears the actor), their assistant feedback and their own AI policy. Plus the toneme
 * measurements of their takes, linked to them only through the ledger row (the eraser leaves them —
 * unlinked, they name no one).
 *
 * Left out: the cached entitlements snapshot (a copy of subscription's section), ledger and prompt
 * ids, the router's route (`attempts`), registry ids of models and providers, the platform's own
 * cost in money (`costMicros`, `currency`) — the learner's spend is `credits`.
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const [calls, feedback, policies] = await Promise.all([
      this.prisma.aiCall.findMany({
        where: { OR: [{ actorUserId: userId }, { payerType: 'user', payerId: userId }] },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.assistFeedback.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.aiPayerPolicy.findMany({ where: { payerType: 'user', payerId: userId } }),
    ]);
    const measurements =
      calls.length === 0
        ? []
        : await this.prisma.tonemeMeasurement.findMany({
            where: { aiCallId: { in: calls.map((c) => c.id) } },
            orderBy: { measuredAt: 'asc' },
          });

    return {
      sections: {
        aiCalls: calls.map((c) => ({
          capability: c.capability,
          surface: c.surface,
          // A school's id when the school paid; the user's own otherwise.
          payerType: c.payerType,
          payerId: c.payerId,
          actorRole: c.actorRole,
          outcome: c.outcome,
          errorCode: c.errorCode,
          credits: c.credits === null ? null : c.credits.toFixed(6),
          inputTokens: c.inputTokens,
          outputTokens: c.outputTokens,
          audioMs: c.audioMs,
          characters: c.characters,
          exerciseId: c.exerciseId,
          createdAt: c.createdAt,
        })),
        assistantFeedback: feedback.map((f) => ({
          helpful: f.helpful,
          reason: f.reason,
          createdAt: f.createdAt,
        })),
        tonemeMeasurements: measurements.map((m) => ({
          language: m.language,
          word: m.word,
          tone: m.tone,
          learnerScore: m.learnerScore,
          learnerFrameRange: m.learnerFrameRange,
          verdict: m.verdict,
          measuredAt: m.measuredAt,
        })),
        aiPolicy: policies.map((p) => ({
          aiEnabled: p.aiEnabled,
          allowedRegions: p.allowedRegions,
          updatedAt: p.updatedAt,
        })),
      },
      assets: [],
    };
  }
}
