import { randomUUID } from 'crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { DATA_EXPORT_ASSET_KIND, DATA_EXPORT_RETENTION_DAYS } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { STORAGE_SERVICE } from '../../../../shared/application/ports/storage.port.js';
import type { IStorageService } from '../../../../shared/application/ports/storage.port.js';
import { MEDIA_ASSET_REPOSITORY } from '../../domain/repositories/media-asset.repository.interface.js';
import type { IMediaAssetRepository } from '../../domain/repositories/media-asset.repository.interface.js';
import { StorageKey } from '../../domain/value-objects/storage-key.vo.js';
import { AssetPurger } from './asset-purger.js';

export const DATA_EXPORT_MIME_TYPE = 'application/zip';

/** A stored archive as operations-service needs it back. */
export interface StoredDataExport {
  assetId: string;
  sizeBytes: number;
  /** `false` when the same export had already been stored (a retried call): nothing was written. */
  created: boolean;
}

export interface DataExportExpiryReport {
  scanned: number;
  deleted: number;
  failed: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** One pass deletes at most this many; the next hour takes the rest. */
const EXPIRY_BATCH = 200;

/**
 * The learner's data archive (plan 96, step 15, Q2): operations-service builds it, this keeps it.
 *
 * An archive is an asset of kind `data_export`, owned by the user, private bucket, READY at once — no
 * processing, no variants. The owner's erasure (`auth.user.deleted`) takes it with every other file of
 * theirs; its own end is `DATA_EXPORT_RETENTION_DAYS` after it was stored, by `expire()`. No orphan
 * sweep lists this kind, and the user's export section does not link it (an archive of archives).
 */
@Injectable()
export class DataExportArchiveService {
  private readonly logger = new Logger(DataExportArchiveService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: IStorageService,
    @Inject(MEDIA_ASSET_REPOSITORY) private readonly assets: IMediaAssetRepository,
    private readonly purger: AssetPurger,
  ) {}

  /**
   * Stores the archive of export `exportId`. A second call for the same export (the collector retried after
   * a lost answer) answers the archive already kept instead of writing another one.
   */
  async store(ownerId: string, exportId: string, filename: string, bytes: Buffer): Promise<StoredDataExport> {
    const existing = await this.prisma.mediaAsset.findFirst({
      where: { entityType: DATA_EXPORT_ASSET_KIND, entityId: exportId, ownerId, deletedAt: null },
      select: { id: true, sizeBytes: true },
    });
    if (existing) return { assetId: existing.id, sizeBytes: Number(existing.sizeBytes), created: false };

    const key = StorageKey.generate(ownerId, filename).value;
    // Bytes first: a row without its object would be a READY file nobody can open.
    await this.storage.uploadObject(key, bytes, DATA_EXPORT_MIME_TYPE, false);

    const now = new Date();
    const asset = await this.prisma.mediaAsset.create({
      data: {
        id: randomUUID(),
        ownerId,
        entityType: DATA_EXPORT_ASSET_KIND,
        entityId: exportId,
        mimeType: DATA_EXPORT_MIME_TYPE,
        sizeBytes: BigInt(bytes.length),
        storageKey: key,
        originalFilename: filename,
        status: 'READY',
        uploadedAt: now,
      },
      select: { id: true },
    });
    this.logger.log(`data export ${exportId} of ${ownerId} stored as ${asset.id} (${bytes.length} bytes)`);
    return { assetId: asset.id, sizeBytes: bytes.length, created: true };
  }

  /**
   * Deletes archives stored more than `DATA_EXPORT_RETENTION_DAYS` ago, oldest first, through the same
   * purger as a user's own delete (row soft-deleted, object removed, `media.deleted`). One failure is
   * logged and counted; the rest go on.
   */
  async expire(now: Date = new Date()): Promise<DataExportExpiryReport> {
    const olderThan = new Date(now.getTime() - DATA_EXPORT_RETENTION_DAYS * DAY_MS);
    const due = await this.prisma.mediaAsset.findMany({
      where: { entityType: DATA_EXPORT_ASSET_KIND, deletedAt: null, createdAt: { lt: olderThan } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: EXPIRY_BATCH,
      select: { id: true },
    });
    if (due.length === 0) return { scanned: 0, deleted: 0, failed: 0 };

    const entities = await this.assets.findByIds(due.map((a) => a.id));
    let deleted = 0;
    let failed = 0;
    for (const asset of entities) {
      try {
        const result = await this.purger.purge(asset);
        if (result.isOk) deleted += 1;
      } catch (err) {
        failed += 1;
        this.logger.error(
          `could not delete expired data export ${asset.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    this.logger.log(`expired data exports: ${deleted} deleted, ${failed} failed of ${due.length}`);
    return { scanned: due.length, deleted, failed };
  }
}
