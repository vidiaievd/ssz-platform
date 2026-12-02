import { ConflictException, Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { userErasedPayload } from '@ssz/contracts';
import { OPS_REPORTS, type IOpsReports } from '../../../../../shared/application/ports/ops-reports.js';
import { SYSTEM_ACTOR } from '../../../domain/billing-account.js';
import { BILLING_ACCOUNT_REPOSITORY, type IBillingAccountRepository } from '../../ports/billing-account.repository.js';
import { GRANT_REPOSITORY, type IGrantRepository } from '../../ports/grant.repository.js';
import { CloseUserAccountCommand, type CloseUserAccountOutcome } from './close-user-account.command.js';

/**
 * VoxOrd plan 07, step 3c. Money records are the one thing a deletion keeps: the account,
 * subscription and grant rows stay (they name no one but the userId), only nothing is left
 * running. Workspaces are not touched — a student-only account owns none.
 *
 * What it closes is what `UserDataExportPrismaReader` exports (plan 96, step 14) — keep the two in step.
 *
 * Then `ops.user.erased` (plan 96, step 16) tells operations-service this share is done — the counts are
 * what was closed, nothing here is deleted. A failed report is only logged: it must not repeat the close.
 */
@CommandHandler(CloseUserAccountCommand)
export class CloseUserAccountHandler implements ICommandHandler<CloseUserAccountCommand, CloseUserAccountOutcome> {
  private readonly logger = new Logger(CloseUserAccountHandler.name);

  constructor(
    @Inject(BILLING_ACCOUNT_REPOSITORY) private readonly accounts: IBillingAccountRepository,
    @Inject(GRANT_REPOSITORY) private readonly grants: IGrantRepository,
    @Inject(OPS_REPORTS) private readonly reports: IOpsReports,
  ) {}

  async execute(command: CloseUserAccountCommand): Promise<CloseUserAccountOutcome> {
    const account = await this.accounts.find(command.type, command.externalId);
    if (!account) {
      await this.report(command.externalId, 0, 0);
      return 'no_account';
    }
    const now = new Date();

    const closed = account.closeAll(SYSTEM_ACTOR, now);
    // The account first: its save checks the revision, and a grant revocation bumps it.
    if (closed.length > 0) {
      const saved = await this.accounts.save(account);
      // Thrown, so the consumer redelivers and the retry loads the newer revision.
      if (saved.isFail) throw new ConflictException(`Account ${account.id} changed meanwhile`);
    }

    const live = await this.grants.listLive(account.id, now);
    let revoked = 0;
    for (const grant of live) {
      if (grant.revoke(SYSTEM_ACTOR, now).isFail) continue;
      // A conflict = someone revoked it first; either way it no longer counts.
      if ((await this.grants.saveRevocation(grant)).isOk) revoked += 1;
    }

    await this.report(command.externalId, closed.length, revoked);
    return closed.length > 0 || live.length > 0 ? 'closed' : 'nothing_open';
  }

  private async report(userId: string, subscriptionsClosed: number, grantsRevoked: number): Promise<void> {
    try {
      await this.reports.userErased(
        userErasedPayload('subscription', userId, {
          subscriptions_closed: subscriptionsClosed,
          grants_revoked: grantsRevoked,
        }),
      );
    } catch (err) {
      this.logger.error(`Erasure report of ${userId} not sent: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
