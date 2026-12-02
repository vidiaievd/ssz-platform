import type {
  MySubmissionsCursor,
  MySubmissionsStatus,
} from '../../domain/repositories/attempt.repository.js';

// "Мои работы" as Prisma `where` clauses. Kept apart from the repository so the selection —
// which is the screen's invariant, not a detail of one query — can be tested without a
// database or the Prisma client (plan 96, step 7).

/**
 * The four buckets as a `where`, or the union of all four for `'all'`.
 *
 * `SCORED` alone is not "approved" — a machine score is not a verdict — so it always
 * carries a delivery: a teacher's signature, or a model's review of the work of a learner
 * nobody reviews, the one delivery with no signature (plan 79, 2.3).
 *
 * `NO_REVIEWER` is the learner's own closing of free-form work nobody reviews (plan 91,
 * 1a.3c; plan 96, П-15). Only free-form work reaches it — a validator that settles the
 * answer scores it instead — so a machine-scored exercise still never makes this list. A
 * probe is left out: it belongs to no exercise the row could open.
 */
export function mySubmissionsWhere(userId: string, status: MySubmissionsStatus) {
  const base = { userId, submittedAt: { not: null } };
  const delivered = {
    status: 'SCORED' as const,
    OR: [{ reviewedByUserId: { not: null } }, { reviewedAt: { not: null } }],
  };
  const self = { status: 'NO_REVIEWER' as const, ephemeral: false };
  if (status === 'pending') return { ...base, status: 'ROUTED_FOR_REVIEW' as const };
  if (status === 'returned') return { ...base, status: 'RETURNED' as const };
  if (status === 'approved') return { ...base, ...delivered };
  if (status === 'self') return { ...base, ...self };
  return {
    ...base,
    OR: [{ status: 'ROUTED_FOR_REVIEW' as const }, { status: 'RETURNED' as const }, delivered, self],
  };
}

/**
 * One page: the bucket, then strictly after the row the last page ended on (newest first).
 *
 * `bucket` may itself be an `OR` (the `'all'` case) — nested under its own `AND` entry
 * rather than spread alongside the keyset's `OR`, so the two do not collide on the same
 * object key and silently drop one of them.
 */
export function mySubmissionsPageWhere(
  userId: string,
  status: MySubmissionsStatus,
  after: MySubmissionsCursor | null,
) {
  const bucket = mySubmissionsWhere(userId, status);
  if (!after) return bucket;
  return {
    AND: [
      bucket,
      {
        OR: [
          { submittedAt: { lt: after.submittedAt } },
          { submittedAt: after.submittedAt, id: { lt: after.id } },
        ],
      },
    ],
  };
}
