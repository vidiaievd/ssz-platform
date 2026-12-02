import type { DataExport, DataExportStatus } from '../../domain/data-export.js';

/** What the learner's screen reads about one request; no asset ids, no failure details beyond the reason. */
export interface DataExportView {
  id: string;
  status: DataExportStatus;
  requestedAt: string;
  finishedAt: string | null;
  /** When the archive and its links stop working (ready / expired only). */
  expiresAt: string | null;
  sizeBytes: number | null;
  /** Files the archive links. */
  filesCount: number;
  failureReason: string | null;
}

export function toDataExportView(e: DataExport): DataExportView {
  return {
    id: e.id,
    status: e.status,
    requestedAt: e.requestedAt.toISOString(),
    finishedAt: e.finishedAt?.toISOString() ?? null,
    expiresAt: e.expiresAt?.toISOString() ?? null,
    sizeBytes: e.sizeBytes,
    filesCount: e.fileAssetIds.length,
    failureReason: e.failure?.reason ?? null,
  };
}
