export const ARCHIVE_STORE = Symbol('ARCHIVE_STORE');

export interface StoredArchive {
  assetId: string;
  sizeBytes: number;
}

export interface SignedLink {
  url: string;
  expiresAt: string;
}

/** media-service as the place archives and the learner's files live (plan 96, Q2 / Q3). */
export interface IArchiveStore {
  /** Keeps the zip as a `data_export` asset owned by the user; a repeat for one export answers the same asset. */
  store(userId: string, exportId: string, filename: string, zip: Buffer): Promise<StoredArchive>;
  /** A link signed for one hour, or `null` when media no longer has the file (deleted, expired). */
  sign(assetId: string): Promise<SignedLink | null>;
  /** Deletes an archive nobody may have any more (the account went while it was being built). */
  discard(assetId: string, ownerId: string): Promise<void>;
}
