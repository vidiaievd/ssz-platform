// The workers import PrismaService by value; loading it would pull in the generated Prisma client.
jest.mock('../../../../src/infrastructure/database/prisma.service.js', () => ({ PrismaService: class {} }));
// ffmpeg is not what is tested: its "conversion" writes a byte where the worker looks for one.
jest.mock('fluent-ffmpeg', () => {
  const make = () => {
    let path = '';
    let done = () => {};
    const command: Record<string, unknown> = {};
    for (const step of ['audioCodec', 'audioBitrate', 'noVideo', 'audioFilter']) command[step] = () => command;
    command.output = (to: string) => ((path = to), command);
    command.on = (event: string, handler: () => void) => (event === 'end' && (done = handler), command);
    command.run = () => {
      jest.requireActual<typeof import('fs')>('fs').writeFileSync(path, 'x');
      done();
    };
    return command;
  };
  return Object.assign(make, { setFfmpegPath: () => {}, setFfprobePath: () => {} });
});

import sharp from 'sharp';
import { MediaAssetEntity } from '../../../../src/modules/assets/domain/entities/media-asset.entity.js';
import { AudioProcessorWorker } from '../../../../src/modules/processing/audio/audio-processor.worker.js';
import { ImageProcessorWorker } from '../../../../src/modules/processing/image/image-processor.worker.js';

// Plan 106, К3: a word's take is deleted the moment it is answered, which can be while it is
// still being converted. The worker used to save the asset it had read before the deletion —
// back to READY, or a new row for a person whose account was erased.

type Fate = 'kept' | 'deleted' | 'erased';

/** The database row as the worker meets it; `fate` befalls it once conversion has begun. */
function setup(kind: 'audio' | 'image', fate: Fate, original: Buffer) {
  const created = MediaAssetEntity.create(
    {
      ownerId: 'learner',
      sizeBytes: 9_000,
      sizeLimits: { maxImageSizeBytes: 10_000, maxAudioSizeBytes: 10_000, maxVideoSizeBytes: 10_000 },
      ...(kind === 'audio'
        ? { entityType: 'submission_recording', entityId: 'word', mimeType: 'audio/webm' }
        : { entityType: 'profile_avatar', entityId: 'learner', mimeType: 'image/png' }),
    },
    'asset-1',
  );
  if (created.isFail) throw new Error(String(created.error));
  const asset = created.value;
  asset.markUploaded();

  let writes = 0;
  const repo = {
    findById: jest.fn(async () => (writes === 0 || fate === 'kept' ? asset : fate === 'erased' ? null : { ...asset, isDeleted: true, storageKey: asset.storageKey, entityType: asset.entityType })),
    // The first write (PROCESSING) finds the row; the deletion comes before the second.
    updateLive: jest.fn(async () => ++writes === 1 || fate === 'kept'),
    save: jest.fn(),
  };
  const variantRow = jest.fn(async () => {
    if (fate === 'erased') throw new Error('Foreign key constraint violated');
    return {};
  });
  const jobs: Array<Record<string, unknown>> = [];
  const note = jest.fn(async ({ data }: { data: Record<string, unknown> }) => void jobs.push(data));
  const prisma = { processingJob: { update: note, updateMany: note }, assetVariant: { create: variantRow } };
  const stored = new Set<string>();
  const storage = {
    getObject: jest.fn(async () => original),
    uploadObject: jest.fn(async (key: string) => void stored.add(key)),
    deleteObject: jest.fn(async (key: string) => void stored.delete(key)),
  };
  const events = { publish: jest.fn(async () => undefined) };
  const inspector = { waveform: jest.fn(async () => ({ peaks: [1], durationMs: 900 })) };
  const speech = {
    write: jest.fn(async () => {
      const storageKey = asset.storageKey.variantKey('speech', 'wav').value;
      stored.add(storageKey);
      return { variantType: 'speech', storageKey, mimeType: 'audio/wav', sizeBytes: 1n };
    }),
  };
  const worker =
    kind === 'audio'
      ? new AudioProcessorWorker(storage as never, repo as never, events as never, prisma as never, inspector as never, speech as never)
      : new ImageProcessorWorker(storage as never, repo as never, events as never, prisma as never);
  return { run: () => worker.process({ data: { assetId: 'asset-1', jobId: 'job-1' } } as never), repo, stored, events, jobs };
}

describe.each(['audio', 'image'] as const)('an %s asset', (kind) => {
  let original: Buffer;
  beforeAll(async () => {
    original =
      kind === 'audio'
        ? Buffer.from('take')
        : await sharp({ create: { width: 4, height: 4, channels: 3, background: 'red' } }).png().toBuffer();
  });

  it('nobody deleted becomes ready and is announced', async () => {
    const s = setup(kind, 'kept', original);
    await s.run();
    expect(s.stored.size).toBe(3);
    expect(s.events.publish).toHaveBeenCalledTimes(1);
    expect(s.jobs.at(-1)).toMatchObject({ status: 'COMPLETED' });
  });

  it.each(['deleted', 'erased'] as const)('%s while it was converted stays gone, with every file written since', async (fate) => {
    const s = setup(kind, fate, original);
    await expect(s.run()).resolves.toBeUndefined();
    expect(s.repo.save).not.toHaveBeenCalled();
    expect([...s.stored]).toEqual([]);
    expect(s.events.publish).not.toHaveBeenCalled();
    expect(s.jobs.at(-1)).toMatchObject({ status: 'COMPLETED', lastError: expect.stringContaining('deleted') });
  });
});

it('a conversion that fails on a live asset is still a failure to retry', async () => {
  const s = setup('image', 'kept', Buffer.from('not an image'));
  await expect(s.run()).rejects.toThrow();
  expect(s.jobs.at(-1)).toMatchObject({ status: 'FAILED' });
});
