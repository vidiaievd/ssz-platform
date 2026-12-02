import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * The user's own payer account — what `CloseUserAccountHandler` closes on `auth.user.deleted` (it keeps
 * the rows: money records): every subscription row (the rows are the plan history) and every grant.
 * A workspace account is the school's, not the user's, and is not exported.
 *
 * Left out: row ids, the account revision, and who assigned, ended or revoked (an administrator's id).
 * A grant's `reason` stays — it is what was written about this user.
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const account = await this.prisma.billingAccount.findUnique({
      where: { type_externalId: { type: 'user', externalId: userId } },
      include: {
        subscriptions: { include: { plan: { select: { code: true, name: true } } }, orderBy: { createdAt: 'asc' } },
        grants: { orderBy: { createdAt: 'asc' } },
      },
    });

    return {
      sections: {
        account: account ? [{ createdAt: account.createdAt }] : [],
        subscriptions: (account?.subscriptions ?? []).map((s) => ({
          planCode: s.plan.code,
          planName: s.plan.name,
          planVersion: s.planVersion,
          status: s.status,
          periodStart: s.periodStart,
          periodEnd: s.periodEnd,
          createdAt: s.createdAt,
          endedAt: s.endedAt,
        })),
        grants: (account?.grants ?? []).map((g) => ({
          featureKey: g.featureKey,
          enabled: g.enabled,
          monthlyCredits: g.monthlyCredits === null ? null : g.monthlyCredits.toFixed(6),
          limits: g.limits,
          startsAt: g.startsAt,
          endsAt: g.endsAt,
          reason: g.reason,
          createdAt: g.createdAt,
          revokedAt: g.revokedAt,
        })),
      },
      assets: [],
    };
  }
}
