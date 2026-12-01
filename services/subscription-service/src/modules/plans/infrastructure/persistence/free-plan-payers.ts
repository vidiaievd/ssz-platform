import type { Prisma } from '../../../../../generated/prisma/client.js';
import { FREE_PLAN_CODES } from '../../../entitlements/domain/entitlements.js';

/**
 * A new version of an audience's free plan changes what its payers without a current
 * subscription resolve to (plan 91, 1.8-1). Their snapshots carry the account revision, and
 * the projections keep a snapshot until a higher revision comes — so the revision of each such
 * account grows here, in the plan's own transaction, and the outbox relay sends the new
 * snapshot within a minute. Subscribers stay on their version (moving them is the migration),
 * and a payer that has no account yet holds a snapshot only until its credit month ends.
 *
 * Any other plan: nothing. Returns how many accounts were touched.
 */
export async function touchFreePlanPayers(tx: Prisma.TransactionClient, planCode: string, now: Date): Promise<number> {
  const type =
    planCode === FREE_PLAN_CODES.workspace ? 'workspace' : planCode === FREE_PLAN_CODES.individual ? 'user' : null;
  if (type === null) return 0;

  const touched = await tx.billingAccount.updateMany({
    where: {
      type,
      // "Current" as in the resolver: open, and its period not yet over.
      subscriptions: {
        none: { status: { in: ['trial', 'active'] }, OR: [{ periodEnd: null }, { periodEnd: { gt: now } }] },
      },
    },
    data: { revision: { increment: 1 } },
  });
  return touched.count;
}
