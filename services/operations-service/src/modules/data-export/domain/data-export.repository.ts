import type { DataExportReadyPayload } from '@ssz/contracts';
import type { AdminAuditEntry } from '../../../shared/application/admin-audit.js';
import type { DataExport, DataExportFailure, DataExportTrigger } from './data-export.js';

export const DATA_EXPORT_REPOSITORY = Symbol('DATA_EXPORT_REPOSITORY');

export interface ReadyArchive {
  archiveAssetId: string;
  sizeBytes: number;
  fileAssetIds: string[];
  finishedAt: Date;
  expiresAt: Date;
}

export type RequestOutcome = { created: DataExport } | { refused: { nextAllowedAt: Date } };

export interface IDataExportRepository {
  /**
   * Opens a `pending` request unless `refuseUntil` (given the user's latest request that counts for the
   * limit, or null) names a date. The check and the insert run under one per-user lock: two taps on the
   * button make one request.
   */
  request(
    userId: string,
    trigger: DataExportTrigger,
    refuseUntil: (latestCounting: DataExport | null) => Date | null,
  ): Promise<RequestOutcome>;

  findById(id: string): Promise<DataExport | null>;
  /** The newest request of the user, whatever its status. */
  findLatest(userId: string): Promise<DataExport | null>;
  /** The newest request that counts for the limit (not `failed`; `trigger` user only). */
  findLatestCounting(userId: string): Promise<DataExport | null>;

  /** Takes the oldest `pending` request and makes it `collecting` (skips rows another replica holds). */
  claimNext(now: Date): Promise<DataExport | null>;

  /**
   * `collecting` → `ready` and the `ops.data_export.ready` event into the outbox, in one transaction.
   * `false` when the row is no longer collecting (the account was deleted meanwhile): nothing written.
   */
  markReady(id: string, archive: ReadyArchive, event: DataExportReadyPayload): Promise<boolean>;
  /** `collecting` → `failed`; `false` when the row is gone or not collecting. */
  markFailed(id: string, failure: DataExportFailure, finishedAt: Date): Promise<boolean>;

  /** Every request of the user (`auth.user.deleted`); answers how many were removed. */
  deleteByUser(userId: string): Promise<number>;

  /** `ready` past `expiresAt` → `expired`. */
  expireReady(now: Date): Promise<number>;
  /** `collecting` started before `startedBefore` → `failed` (`interrupted`). */
  failStale(startedBefore: Date, now: Date): Promise<number>;
  /** Rows requested before `requestedBefore`. */
  deleteRequestedBefore(requestedBefore: Date): Promise<number>;

  /** The user's requests, newest first (support's view, step 17). */
  listByUser(userId: string, limit: number): Promise<DataExport[]>;

  /**
   * Support's extra request (step 17): a `pending` row with trigger `admin`, past the learner's limit, and
   * the admin trail entry `audit(exportId)` with its outbox event — one transaction.
   */
  requestBySupport(userId: string, audit: (exportId: string) => AdminAuditEntry): Promise<DataExport>;
}
