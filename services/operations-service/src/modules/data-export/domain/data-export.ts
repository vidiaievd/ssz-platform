import { DATA_EXPORT_MIN_INTERVAL_DAYS, DATA_EXPORT_RETENTION_DAYS, type UserDataService } from '@ssz/contracts';

// The learner's data export (plan 96, step 15; GDPR art. 15 / 20). Pure rules, no I/O.

/**
 * - `pending` — asked for, waiting for the collector;
 * - `collecting` — the collector is asking the services;
 * - `ready` — the archive is in media, links are signed until `expiresAt`;
 * - `failed` — a section did not come (or the archive could not be stored); no partial archive is given;
 * - `expired` — was ready, its days are over (media deletes the file by itself).
 */
export type DataExportStatus = 'pending' | 'collecting' | 'ready' | 'failed' | 'expired';

export type DataExportTrigger = 'user' | 'admin';

export interface DataExportFailure {
  reason: 'sections_missing' | 'archive_not_stored' | 'interrupted';
  /** For `sections_missing`: services whose section did not come after the retry. */
  services?: UserDataService[];
}

export interface DataExport {
  id: string;
  userId: string;
  status: DataExportStatus;
  trigger: DataExportTrigger;
  requestedAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  expiresAt: Date | null;
  archiveAssetId: string | null;
  sizeBytes: number | null;
  fileAssetIds: string[];
  failure: DataExportFailure | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A collector that has not finished in this long was cut off (a restart); the request is failed. */
export const STALE_COLLECTING_MS = 15 * 60 * 1000;

/** Rows older than this are deleted — far past the 30-day limit they are kept for. */
export const DATA_EXPORT_ROW_RETENTION_DAYS = 90;

/**
 * Does this request count for the limit? Everything but a failure does: a learner whose archive failed
 * may ask again at once — the failure is ours. An expired archive still counts (it was given).
 */
export function countsForLimit(status: DataExportStatus): boolean {
  return status !== 'failed';
}

/**
 * When the learner may ask again, given their latest request that counts; `null` = now. Admin-made
 * exports (step 17) are support's extra ones and never hold the learner's button back.
 */
export function nextAllowedAt(latestCounting: Pick<DataExport, 'requestedAt'> | null, now: Date): Date | null {
  if (!latestCounting) return null;
  const at = new Date(latestCounting.requestedAt.getTime() + DATA_EXPORT_MIN_INTERVAL_DAYS * DAY_MS);
  return at.getTime() > now.getTime() ? at : null;
}

/** When a just-stored archive stops being served. */
export function archiveExpiresAt(finishedAt: Date): Date {
  return new Date(finishedAt.getTime() + DATA_EXPORT_RETENTION_DAYS * DAY_MS);
}

export type ArchiveAccess = 'ok' | 'not_ready' | 'expired';

/**
 * May the archive (or a file it links) be signed now? Not before it is ready; not after its end, even if
 * the hourly pass has not yet flipped the row to `expired`.
 */
export function archiveAccess(e: Pick<DataExport, 'status' | 'expiresAt'>, now: Date): ArchiveAccess {
  if (e.status === 'expired') return 'expired';
  if (e.status !== 'ready') return 'not_ready';
  if (!e.expiresAt || e.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'ok';
}

/** File name the archive is saved under: one per day is enough to tell two apart. */
export function archiveFilename(finishedAt: Date): string {
  return `ssz-data-export-${finishedAt.toISOString().slice(0, 10)}.zip`;
}
