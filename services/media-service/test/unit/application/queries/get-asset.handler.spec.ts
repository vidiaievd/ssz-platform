import { GetAssetHandler } from '../../../../src/modules/assets/application/queries/get-asset/get-asset.handler.js';
import { GetAssetQuery } from '../../../../src/modules/assets/application/queries/get-asset/get-asset.query.js';
import { MediaAssetEntity } from '../../../../src/modules/assets/domain/entities/media-asset.entity.js';
import type { IMediaAssetRepository } from '../../../../src/modules/assets/domain/repositories/media-asset.repository.interface.js';
import type { IStorageService } from '../../../../src/shared/application/ports/storage.port.js';

const SIZE_LIMITS = {
  maxImageSizeBytes: 20 * 1024 * 1024,
  maxAudioSizeBytes: 100 * 1024 * 1024,
  maxVideoSizeBytes: 500 * 1024 * 1024,
};

function makeAsset(overrides?: { entityType?: string | null }) {
  const result = MediaAssetEntity.create({
    ownerId: 'owner-1',
    mimeType: 'image/jpeg',
    sizeBytes: 2048,
    originalFilename: 'photo.jpg',
    entityType: overrides?.entityType ?? undefined,
    sizeLimits: SIZE_LIMITS,
  });
  return result.value;
}

function makeHandler(asset: MediaAssetEntity | null = makeAsset()) {
  const repo: jest.Mocked<IMediaAssetRepository> = {
    findById: jest.fn().mockResolvedValue(asset),
    findByIdAndOwner: jest.fn().mockResolvedValue(asset),
    findByIds: jest.fn(),
    findMany: jest.fn(),
    countMany: jest.fn(),
    findRecordingsOlderThan: jest.fn(),
    findReadyRecordingsWithoutVariant: jest.fn(),
    findAbandonedUploadsOlderThan: jest.fn(),
    findContentAssetsOlderThan: jest.fn(),
    findSupersededBefore: jest.fn(),
    findReplacedBy: jest.fn(),
    save: jest.fn(),
    updateLive: jest.fn(),
    delete: jest.fn(),
  };

  const storage: jest.Mocked<IStorageService> = {
    generatePresignedUploadUrl: jest.fn(),
    generatePresignedDownloadUrl: jest.fn().mockResolvedValue('https://minio/private/presigned'),
    getPublicUrl: jest.fn().mockReturnValue('https://minio/public/key'),
    objectExists: jest.fn(),
    getObjectMetadata: jest.fn(),
    deleteObject: jest.fn(),
    getObject: jest.fn(),
    uploadObject: jest.fn(),
  };

  const prisma = {
    assetVariant: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };

  const config = { get: jest.fn().mockReturnValue({ narrationRetentionDays: 30 }) };
  const handler = new GetAssetHandler(repo as any, storage as any, prisma as any, config as any);
  return { handler, repo, storage, prisma };
}

describe('GetAssetHandler', () => {
  it('returns asset view with presigned URL for private asset', async () => {
    const asset = makeAsset();
    const { handler } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'owner-1'));

    expect(result.isOk).toBe(true);
    expect(result.value.id).toBe(asset.id);
    expect(result.value.url).toBe('https://minio/private/presigned');
    expect(result.value.variants).toEqual([]);
  });

  it('reports a new asset as an upload with no synthesis (plan 74)', async () => {
    const asset = makeAsset();
    const { handler } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'owner-1'));

    expect(result.value.origin).toBe('UPLOAD');
    expect(result.value.synthesis).toBeNull();
    expect(result.value).toMatchObject({ supersededAt: null, supersededBy: null, restorableUntil: null });
  });

  it('reports a replaced lesson asset with the date it stays restorable until (D5)', async () => {
    const asset = makeAsset({ entityType: 'lesson_asset' });
    asset.supersede('asset-2', new Date('2026-10-14T10:00:00.000Z'));
    const { handler } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'owner-1'));

    expect(result.value).toMatchObject({
      supersededAt: '2026-10-14T10:00:00.000Z',
      supersededBy: 'asset-2',
      restorableUntil: '2026-11-13T10:00:00.000Z',
    });
  });

  it('returns direct public URL for profile_avatar entity type', async () => {
    const asset = makeAsset({ entityType: 'profile_avatar' });
    const { handler, storage } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'owner-1'));

    expect(result.isOk).toBe(true);
    expect(result.value.url).toBe('https://minio/public/key');
    expect(storage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
    expect(storage.getPublicUrl).toHaveBeenCalled();
  });

  it('includes variants with URLs in response', async () => {
    const asset = makeAsset();
    const { handler, prisma } = makeHandler(asset);
    prisma.assetVariant.findMany.mockResolvedValue([
      { variantType: 'thumb_256', storageKey: 'user/uuid/variants/thumb_256.webp', mimeType: 'image/webp', sizeBytes: 5000n },
    ]);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'owner-1'));

    expect(result.isOk).toBe(true);
    expect(result.value.variants).toHaveLength(1);
    expect(result.value.variants[0].variantType).toBe('thumb_256');
    expect(result.value.variants[0].url).toBe('https://minio/private/presigned');
  });

  it('returns ASSET_NOT_FOUND when repo returns null', async () => {
    const { handler } = makeHandler(null);

    const result = await handler.execute(new GetAssetQuery('missing', 'owner-1'));

    expect(result.isFail).toBe(true);
    expect(result.error).toBe('ASSET_NOT_FOUND');
  });

  it('returns ASSET_NOT_FOUND for deleted assets', async () => {
    const asset = makeAsset();
    asset.softDelete();
    const { handler } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'owner-1'));

    expect(result.isFail).toBe(true);
    expect(result.error).toBe('ASSET_NOT_FOUND');
  });

  it('allows a non-owner to read a READY lesson_asset (published content)', async () => {
    const asset = makeAsset({ entityType: 'lesson_asset' });
    asset.markUploaded();
    asset.markReadyWithoutProcessing();
    const { handler } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'student-1'));

    expect(result.isOk).toBe(true);
    expect(result.value.url).toBe('https://minio/private/presigned');
  });

  it('denies a non-owner reading a lesson_asset that is not yet READY', async () => {
    const asset = makeAsset({ entityType: 'lesson_asset' });
    const { handler } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'student-1'));

    expect(result.isFail).toBe(true);
    expect(result.error).toBe('ASSET_NOT_FOUND');
  });

  it('denies a non-owner reading an asset without a content entityType', async () => {
    const asset = makeAsset();
    const { handler } = makeHandler(asset);

    const result = await handler.execute(new GetAssetQuery(asset.id, 'student-1'));

    expect(result.isFail).toBe(true);
    expect(result.error).toBe('ASSET_NOT_FOUND');
  });

  describe('submission_recording (plan 70)', () => {
    function makeReadyRecording() {
      const asset = MediaAssetEntity.create({
        ownerId: 'student-1',
        mimeType: 'audio/webm',
        sizeBytes: 150_000,
        entityType: 'submission_recording',
        entityId: 'attempt-1',
        sizeLimits: SIZE_LIMITS,
      }).value;
      asset.recordDuration(12_400);
      asset.markUploaded();
      asset.startProcessing();
      asset.attachWaveform([0.5, 1], 12_350);
      asset.markReady([]);
      return asset;
    }

    it('gives the owner duration and peaks', async () => {
      const asset = makeReadyRecording();
      const { handler } = makeHandler(asset);

      const result = await handler.execute(new GetAssetQuery(asset.id, 'student-1'));

      expect(result.isOk).toBe(true);
      expect(result.value.durationMs).toBe(12_400);
      expect(result.value.peaks).toEqual([0.5, 1]);
    });

    it('hides a READY recording from anyone but its owner', async () => {
      const asset = makeReadyRecording();
      const { handler } = makeHandler(asset);

      const result = await handler.execute(new GetAssetQuery(asset.id, 'someone-else'));

      expect(result.isFail).toBe(true);
      expect(result.error).toBe('ASSET_NOT_FOUND');
    });
  });
});
