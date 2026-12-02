import type { ErasureReport } from './erasure.js';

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
}
