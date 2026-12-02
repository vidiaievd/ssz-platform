import { USER_DATA_SERVICES, type UserDataService, type UserErasedPayload } from '@ssz/contracts';

/**
 * The erasure ledger (plan 96, step 16): which services confirmed `auth.user.deleted` for a user.
 * Shown only — operations-service never erases or retries anything for another service.
 */
export type ErasureStatus = 'pending' | 'overdue' | 'complete';

export interface ErasureReport {
  service: UserDataService;
  outcome: UserErasedPayload['outcome'];
  counts: Record<string, number>;
  erasedAt: Date;
  receivedAt: Date;
}

export interface UserErasure {
  userId: string;
  openedAt: Date;
  deletedAt: Date | null;
  completedAt: Date | null;
  reports: ErasureReport[];
}

/** Services of `USER_DATA_SERVICES` that have not reported yet, in the list's order. */
export function missingServices(reported: Iterable<string>): UserDataService[] {
  const seen = new Set(reported);
  return USER_DATA_SERVICES.filter((service) => !seen.has(service));
}

/**
 * `complete` once every service reported; `overdue` when someone is still silent `overdueHours` after the
 * deletion (its own time, else when the ledger heard of it); `pending` before that.
 */
export function erasureStatus(
  erasure: Pick<UserErasure, 'openedAt' | 'deletedAt' | 'completedAt'>,
  now: Date,
  overdueHours: number,
): ErasureStatus {
  if (erasure.completedAt) return 'complete';
  const since = erasure.deletedAt ?? erasure.openedAt;
  return now.getTime() - since.getTime() > overdueHours * 3_600_000 ? 'overdue' : 'pending';
}

/**
 * Checks an incoming report: the service is taken from the exchange it came on, the payload's own
 * `service` must agree, the user and outcome must be there. Anything else is not a report.
 */
export function parseErasureReport(
  fromService: UserDataService,
  payload: unknown,
): { userId: string; report: Omit<ErasureReport, 'receivedAt'> } | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Partial<UserErasedPayload>;
  if (p.service !== fromService) return null;
  if (typeof p.userId !== 'string' || !p.userId) return null;
  if (p.outcome !== 'erased' && p.outcome !== 'nothing_to_erase') return null;
  const erasedAt = typeof p.erasedAt === 'string' ? new Date(p.erasedAt) : null;
  if (!erasedAt || Number.isNaN(erasedAt.getTime())) return null;
  const counts: Record<string, number> = {};
  if (typeof p.counts === 'object' && p.counts !== null) {
    for (const [table, n] of Object.entries(p.counts)) {
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) counts[table] = Math.trunc(n);
    }
  }
  return { userId: p.userId, report: { service: fromService, outcome: p.outcome, counts, erasedAt } };
}
