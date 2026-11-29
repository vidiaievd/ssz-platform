import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GetPlaybackQuery, type AssetPlayback } from './get-playback.query.js';
import { MEDIA_ASSET_REPOSITORY } from '../../../domain/repositories/media-asset.repository.interface.js';
import type { IMediaAssetRepository } from '../../../domain/repositories/media-asset.repository.interface.js';
import { STORAGE_SERVICE, isPublicEntityType } from '../../../../../shared/application/ports/storage.port.js';
import type { IStorageService } from '../../../../../shared/application/ports/storage.port.js';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import type { AppConfig } from '../../../../../config/configuration.js';
import { SPEECH_VARIANT } from '../../../domain/policies/recording-policy.js';
import { WORD_REFERENCE_CLIP } from '../../../domain/policies/reference-clip-policy.js';

// The variant every browser plays; the opus one is the smaller but Safari is not sure of it.
const PLAYBACK_VARIANT = 'mp3';

// Only assets whose bytes are in storage can be played: not before the upload, not
// after a refusal (the object is removed) and not after a delete.
const PLAYABLE = new Set(['UPLOADED', 'PROCESSING', 'READY']);

@QueryHandler(GetPlaybackQuery)
export class GetPlaybackHandler implements IQueryHandler<GetPlaybackQuery, AssetPlayback[]> {
  constructor(
    @Inject(MEDIA_ASSET_REPOSITORY) private readonly assetRepo: IMediaAssetRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: IStorageService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig>,
  ) {}

  async execute(query: GetPlaybackQuery): Promise<AssetPlayback[]> {
    const assets = (await this.assetRepo.findByIds([...new Set(query.ids)])).filter((a) =>
      PLAYABLE.has(a.status),
    );
    if (assets.length === 0) return [];

    const speech = query.variant === 'speech';
    const variants = await this.prisma.assetVariant.findMany({
      where: {
        assetId: { in: assets.map((a) => a.id) },
        variantType: speech ? SPEECH_VARIANT : PLAYBACK_VARIANT,
      },
    });
    // A word reference of the trainer (plan 95) is played as stored: its waveform and sounds are
    // timed on that WAV, and an mp3 encoder's delay would move the sound under them.
    const asStored = new Set(assets.filter((a) => a.entityType === WORD_REFERENCE_CLIP).map((a) => a.id));
    const variantOf = new Map(
      variants.filter((v) => speech || !asStored.has(v.assetId)).map((v) => [v.assetId, v]),
    );
    // A recogniser fed the original container would refuse it — no fallback for speech.
    const served = speech ? assets.filter((a) => variantOf.has(a.id)) : assets;
    if (served.length === 0) return [];

    const ttl = this.config.get<AppConfig['upload']>('upload')!.presignedDownloadTtlSeconds;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    return Promise.all(
      served.map(async (a) => {
        const variant = variantOf.get(a.id);
        const key = variant?.storageKey ?? a.storageKey.value;
        const url = isPublicEntityType(a.entityType)
          ? this.storage.getPublicUrl(key)
          : await this.storage.generatePresignedDownloadUrl(key, ttl);
        return {
          id: a.id,
          url,
          mimeType: variant?.mimeType ?? a.mimeType.value,
          expiresAt,
          durationMs: a.durationMs,
          peaks: a.peaks,
        };
      }),
    );
  }
}
