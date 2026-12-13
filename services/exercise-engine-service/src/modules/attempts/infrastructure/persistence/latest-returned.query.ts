// "Which returned attempt is still the one to redo" as a Prisma query plus the rule applied to
// its answer. Kept apart from the repository so the rule can be tested without a database or
// the Prisma client (plan 91, 1.8-141).

/**
 * The learner's newest hand-in of this exercise, whatever came of it.
 *
 * Ordered by the hand-in, not by the start: an attempt opened before the teacher returned
 * the previous one and handed in after it (1.8-142) is still the later work. Ties — never
 * expected, a learner hands in one attempt at a time — fall back to the start and the id so
 * the answer is stable.
 */
export function latestHandInQuery(userId: string, exerciseId: string) {
  return {
    where: { userId, exerciseId, submittedAt: { not: null } },
    orderBy: [
      { submittedAt: 'desc' as const },
      { startedAt: 'desc' as const },
      { id: 'desc' as const },
    ],
  };
}

/**
 * The newest hand-in is the returned attempt to redo only while it is itself `RETURNED`.
 *
 * Any later hand-in — scored, waiting for a teacher, returned again — supersedes an older
 * return: that one is history, and a resubmit must neither resume it nor count from it.
 */
export function returnedOrNull<T extends { status: string }>(newestHandIn: T | null): T | null {
  return newestHandIn?.status === 'RETURNED' ? newestHandIn : null;
}
