export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');

export interface PresignedUploadResult {
  uploadUrl: string;
  expiresAt: Date;
}

export interface ObjectMetadata {
  sizeBytes: bigint;
  mimeType: string;
  lastModified: Date;
}

export interface IStorageService {
  /**
   * Generate a pre-signed PUT URL. Client uploads directly to MinIO/S3.
   * @param isPublic - true for public bucket (avatars), false for private
   */
  generatePresignedUploadUrl(
    key: string,
    mimeType: string,
    isPublic: boolean,
    ttlSeconds: number,
  ): Promise<PresignedUploadResult>;

  /**
   * Generate a pre-signed GET URL for private bucket assets.
   * For public bucket assets, use getPublicUrl() instead.
   */
  generatePresignedDownloadUrl(key: string, ttlSeconds: number): Promise<string>;

  /** Direct public URL — only valid for assets in the public bucket. */
  getPublicUrl(key: string): string;

  /** Returns true if the object exists in the given bucket. */
  objectExists(key: string, isPublic: boolean): Promise<boolean>;

  /** Returns object metadata, or null if it does not exist. */
  getObjectMetadata(key: string, isPublic: boolean): Promise<ObjectMetadata | null>;

  deleteObject(key: string, isPublic: boolean): Promise<void>;

  /** Download object content as a Buffer (used by processing workers). */
  getObject(key: string, isPublic: boolean): Promise<Buffer>;

  /** Upload raw bytes as an object (used by processing workers for variants). */
  uploadObject(key: string, data: Buffer, mimeType: string, isPublic: boolean): Promise<void>;
}

// Determines which bucket an asset belongs to based on entityType.
// profile_avatar → public (direct URL access), everything else → private.
export function isPublicEntityType(entityType: string | null): boolean {
  return entityType === 'profile_avatar';
}

// Media embedded in published course content (lesson/exercise markdown).
// media-service has no notion of courses or enrollment — a student reaching
// this assetId already means content-service/BFF let them see the lesson
// that references it, so read access here only needs to widen past the
// uploader (the school/teacher who authored it) to any authenticated user.
// A reference clip (plan 88) and a word reference of the pronunciation trainer (plan 95) are read
// the same way: made for every course, owned by the platform.
const CONTENT_ENTITY_TYPES = new Set(['lesson_asset', 'exercise_asset', 'reference_clip', 'word_reference_clip']);

export function isContentEntityType(entityType: string | null): boolean {
  return entityType !== null && CONTENT_ENTITY_TYPES.has(entityType);
}
