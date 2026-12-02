import type { ErasureReport, ErasureStatus, UserErasure } from './erasure.js';

export const ERASURE_REPOSITORY = Symbol('ERASURE_REPOSITORY');

export type RecordReportOutcome = 'recorded' | 'repeated' | 'duplicate_event';

export interface IErasureRepository {
  /** Opens the user's row on `auth.user.deleted` (or dates the row a report opened first). Idempotent. */
  open(userId: string, deletedAt: Date): Promise<void>;

  /**
   * Stores one service's report under the event's id, in one transaction with `processed_events`: opens
   * the row if the report came first, keeps the first report of a service, and sets `completedAt` when
   * this one was the last missing. `duplicate_event` — the event was already taken; `repeated` — the
   * service had reported already (nothing changed).
   */
  recordReport(
    eventId: string,
    userId: string,
    report: Omit<ErasureReport, 'receivedAt'>,
    now: Date,
  ): Promise<{ outcome: RecordReportOutcome; completed: boolean }>;

  /**
   * Rows for the admin page (step 17): open ones first, oldest first (so the overdue lead), then the
   * complete ones, newest first. `overdueBefore` = now − the overdue threshold; `status` filters by the
   * same rule as `erasureStatus`. Reports carry only their service (enough for «who is missing»).
   */
  list(
    status: ErasureStatus | null,
    overdueBefore: Date,
    page: number,
    limit: number,
  ): Promise<{ items: UserErasure[]; total: number }>;

  /** One user's row with every report; null when the ledger never heard of the user. */
  find(userId: string): Promise<UserErasure | null>;
}
