import { DescribeAssetsHandler } from '../../../../src/modules/assets/application/queries/describe-assets/describe-assets.handler.js';
import { DescribeAssetsQuery } from '../../../../src/modules/assets/application/queries/describe-assets/describe-assets.query.js';
import { GetPlaybackHandler } from '../../../../src/modules/assets/application/queries/get-playback/get-playback.handler.js';
import { GetPlaybackQuery } from '../../../../src/modules/assets/application/queries/get-playback/get-playback.query.js';
import { MediaAssetEntity } from '../../../../src/modules/assets/domain/entities/media-asset.entity.js';

const SIZE_LIMITS = {
  maxImageSizeBytes: 20 * 1024 * 1024,
  maxAudioSizeBytes: 100 * 1024 * 1024,
  maxVideoSizeBytes: 500 * 1024 * 1024,
};

function recording(stage: 'pending' | 'uploaded' | 'ready' | 'failed' | 'deleted') {
  const asset = MediaAssetEntity.create({
    ownerId: 'student-1',
    mimeType: 'audio/webm;codecs=opus',
    sizeBytes: 150_000,
    entityType: 'submission_recording',
    entityId: 'attempt-1',
    sizeLimits: SIZE_LIMITS,
  }).value;
  if (stage === 'pending') return asset;
  if (stage === 'failed') {
    asset.markFailed();
    return asset;
  }
  asset.recordDuration(12_400);
  asset.markUploaded();
  if (stage === 'uploaded') return asset;
  asset.startProcessing();
  asset.attachWaveform([0.2, 1], 12_350);
  asset.markReady([]);
  if (stage === 'deleted') asset.softDelete();
  return asset;
}

function repoWith(assets: MediaAssetEntity[]) {
  return {
    findByIds: jest.fn().mockImplementation(async (ids: string[]) => assets.filter((a) => ids.includes(a.id))),
  };
}

describe('DescribeAssetsHandler', () => {
  it('describes known assets and leaves unknown ids out', async () => {
    const ready = recording('ready');
    const failed = recording('failed');
    const repo = repoWith([ready, failed]);
    const handler = new DescribeAssetsHandler(repo as any);

    const out = await handler.execute(new DescribeAssetsQuery([ready.id, failed.id, 'missing', ready.id]));

    expect(repo.findByIds).toHaveBeenCalledWith([ready.id, failed.id, 'missing']);
    expect(out).toEqual([
      {
        id: ready.id,
        ownerId: 'student-1',
        entityType: 'submission_recording',
        entityId: 'attempt-1',
        status: 'READY',
        mimeType: 'audio/webm',
        sizeBytes: 150_000,
        durationMs: 12_400,
        origin: 'UPLOAD',
        textHash: null,
        lengthScale: null,
        pauseScale: null,
        voiceId: null,
        speakerVoices: null,
        reference: null,
      },
      expect.objectContaining({ id: failed.id, status: 'FAILED', durationMs: null }),
    ]);
  });

  it('gives a reference clip its self-check (plan 88, step 8.2)', async () => {
    const reference = {
      word: 'bønner',
      sentence: 'Nå sier jeg bønner igjen.',
      tone: 2 as const,
      wordSpan: { startMs: 820, endMs: 1240 },
      stressedVowel: { startMs: 870, endMs: 940 },
      tries: [
        {
          voice: 'nb-NO-PernilleNeural',
          outcome: 'kept',
          accuracy: 98,
          measure: { onset: 2.1, post: -1.2, score: 3.3, tone: 2 as const },
        },
      ],
    };
    const clip = MediaAssetEntity.create({
      ownerId: '00000000-0000-0000-0000-000000000000',
      mimeType: 'audio/wav',
      sizeBytes: 1,
      entityType: 'reference_clip',
      entityId: 'nb:bønner',
      origin: 'SYNTHESIZED',
      sizeLimits: SIZE_LIMITS,
    }).value;
    clip.attachSynthesis(
      { provider: 'ai-service', voice: 'nb-NO-PernilleNeural', lang: 'nb', textHash: 'a'.repeat(64), segments: 1, reference },
      72_000n,
    );

    const handler = new DescribeAssetsHandler(repoWith([clip]) as any);
    const [out] = await handler.execute(new DescribeAssetsQuery([clip.id]));

    expect(out).toMatchObject({ origin: 'SYNTHESIZED', entityType: 'reference_clip', reference });
  });
});

describe('GetPlaybackHandler', () => {
  function makeHandler(assets: MediaAssetEntity[], variants: unknown[] = []) {
    const storage = {
      generatePresignedDownloadUrl: jest.fn().mockImplementation(async (key: string) => `https://minio/${key}`),
      getPublicUrl: jest.fn(),
    };
    const prisma = { assetVariant: { findMany: jest.fn().mockResolvedValue(variants) } };
    const config = { get: jest.fn().mockReturnValue({ presignedDownloadTtlSeconds: 3600 }) };
    const handler = new GetPlaybackHandler(repoWith(assets) as any, storage as any, prisma as any, config as any);
    return { handler, storage, prisma };
  }

  it('serves the mp3 variant with duration and peaks', async () => {
    const asset = recording('ready');
    const { handler, prisma } = makeHandler(
      [asset],
      [{ assetId: asset.id, variantType: 'mp3', storageKey: 'k/variants/mp3.mp3', mimeType: 'audio/mpeg' }],
    );

    const [out] = await handler.execute(new GetPlaybackQuery([asset.id]));

    expect(prisma.assetVariant.findMany).toHaveBeenCalledWith({
      where: { assetId: { in: [asset.id] }, variantType: 'mp3' },
    });
    expect(out).toEqual({
      id: asset.id,
      url: 'https://minio/k/variants/mp3.mp3',
      mimeType: 'audio/mpeg',
      expiresAt: expect.any(String),
      durationMs: 12_400,
      peaks: [0.2, 1],
    });
  });

  it('plays a word reference of the trainer as its stored WAV, even once an mp3 exists (plan 95)', async () => {
    const asset = MediaAssetEntity.create({
      ownerId: '00000000-0000-0000-0000-000000000000',
      mimeType: 'audio/wav',
      sizeBytes: 18_000,
      entityType: 'word_reference_clip',
      entityId: 'nb:takk:nb-NO-FinnNeural',
      sizeLimits: SIZE_LIMITS,
    }).value;
    asset.markUploaded();
    const { handler } = makeHandler(
      [asset],
      [{ assetId: asset.id, variantType: 'mp3', storageKey: 'k/variants/mp3.mp3', mimeType: 'audio/mpeg' }],
    );
    const [out] = await handler.execute(new GetPlaybackQuery([asset.id]));
    expect(out).toMatchObject({ mimeType: 'audio/wav', url: `https://minio/${asset.storageKey.value}` });
  });

  it('falls back to the original before processing is done', async () => {
    const asset = recording('uploaded');
    const { handler } = makeHandler([asset]);

    const [out] = await handler.execute(new GetPlaybackQuery([asset.id]));

    expect(out!.url).toBe(`https://minio/${asset.storageKey.value}`);
    expect(out!.mimeType).toBe('audio/webm');
    expect(out!.peaks).toBeNull();
  });

  it('leaves out assets whose bytes are not in storage', async () => {
    const assets = [recording('pending'), recording('failed'), recording('deleted')];
    const { handler, prisma } = makeHandler(assets);

    const out = await handler.execute(new GetPlaybackQuery(assets.map((a) => a.id)));

    expect(out).toEqual([]);
    expect(prisma.assetVariant.findMany).not.toHaveBeenCalled();
  });

  it('serves the speech WAV when asked, with no fallback to the original', async () => {
    const ready = recording('ready');
    const processing = recording('uploaded');
    const { handler, prisma } = makeHandler(
      [ready, processing],
      [{ assetId: ready.id, variantType: 'speech', storageKey: 'k/variants/speech.wav', mimeType: 'audio/wav' }],
    );

    const out = await handler.execute(new GetPlaybackQuery([ready.id, processing.id], 'speech'));

    expect(prisma.assetVariant.findMany).toHaveBeenCalledWith({
      where: { assetId: { in: [ready.id, processing.id] }, variantType: 'speech' },
    });
    expect(out).toEqual([
      expect.objectContaining({ id: ready.id, url: 'https://minio/k/variants/speech.wav', mimeType: 'audio/wav' }),
    ]);
  });

  it('answers empty for speech when no asset has the variant yet', async () => {
    const { handler, storage } = makeHandler([recording('ready')]);

    expect(await handler.execute(new GetPlaybackQuery([recording('ready').id], 'speech'))).toEqual([]);
    expect(storage.generatePresignedDownloadUrl).not.toHaveBeenCalled();
  });
});
