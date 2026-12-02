import { Injectable } from '@nestjs/common';
import type { UserDataExportAssetRef, UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/** Files whose bytes can still be fetched; the archive links only those. */
const FETCHABLE = new Set(['UPLOADED', 'READY']);

/**
 * The user's archive itself (plan 96, step 15) is the user's file too, but an archive listing the
 * archives before it would grow with every export.
 */
const NOT_LINKED = new Set(['data_export']);

/**
 * Every asset the user owns — what `EraseOwnerAssetsHandler` deletes on `auth.user.deleted`, soft-deleted
 * ones included (their row is still kept here). Each fetchable one is also an asset reference, so the
 * collector can link it; exercise-engine references the same recordings from its attempts — the
 * collector keeps one link per asset id.
 *
 * Left out: storage keys, variants and processing jobs (copies and bookkeeping of the same file), the
 * waveform, and how a synthesized file was made (provider, voice, text hash).
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const rows = await this.prisma.mediaAsset.findMany({ where: { ownerId: userId }, orderBy: { createdAt: 'asc' } });

    const assets: UserDataExportAssetRef[] = rows
      .filter((a) => a.deletedAt === null && FETCHABLE.has(a.status) && !NOT_LINKED.has(a.entityType ?? ''))
      .map((a) => ({
        assetId: a.id,
        section: 'files',
        kind: a.entityType ?? 'upload',
        createdAt: a.createdAt.toISOString(),
        ...(a.originalFilename ? { label: a.originalFilename } : {}),
      }));

    return {
      sections: {
        files: rows.map((a) => ({
          assetId: a.id,
          kind: a.entityType,
          attachedTo: a.entityId,
          mimeType: a.mimeType,
          sizeBytes: Number(a.sizeBytes),
          originalFilename: a.originalFilename,
          status: a.status,
          origin: a.origin,
          durationMs: a.durationMs,
          uploadedAt: a.uploadedAt,
          createdAt: a.createdAt,
          supersededAt: a.supersededAt,
          deletedAt: a.deletedAt,
        })),
      },
      assets,
    };
  }
}
