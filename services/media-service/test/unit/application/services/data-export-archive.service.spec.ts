import { DataExportArchiveService } from '../../../../src/modules/assets/application/services/data-export-archive.service.js';
import {
  InternalDataExportsController,
  StoreDataExportQueryDto,
} from '../../../../src/modules/assets/presentation/controllers/internal-data-exports.controller.js';
import { Result } from '../../../../src/shared/kernel/result.js';

const OWNER = '11111111-1111-4111-8111-111111111111';
const EXPORT = '22222222-2222-4222-8222-222222222222';
const NOW = new Date('2026-12-10T12:00:00Z');
const ZIP = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('rest of the archive')]);

function make() {
  const prisma = {
    mediaAsset: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'asset-1' }),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const storage = { uploadObject: jest.fn().mockResolvedValue(undefined) };
  const assets = { findByIds: jest.fn(async (ids: string[]) => ids.map((id) => ({ id }))) };
  const purger = { purge: jest.fn(async () => Result.ok()) };
  const service = new DataExportArchiveService(prisma as never, storage as never, assets as never, purger as never);
  return { service, prisma, storage, assets, purger };
}

describe('DataExportArchiveService.store (plan 96, step 15)', () => {
  it('uploads the zip to the private bucket and keeps a READY data_export owned by the user', async () => {
    const m = make();

    const out = await m.service.store(OWNER, EXPORT, 'ssz-data-export-2026-12-10.zip', ZIP);

    expect(out).toEqual({ assetId: 'asset-1', sizeBytes: ZIP.length, created: true });
    const [key, bytes, mime, isPublic] = m.storage.uploadObject.mock.calls[0]!;
    expect(key).toMatch(new RegExp(`^${OWNER}/[0-9a-f-]{36}/ssz-data-export-2026-12-10\\.zip$`));
    expect(bytes).toBe(ZIP);
    expect(mime).toBe('application/zip');
    expect(isPublic).toBe(false);
    expect(m.prisma.mediaAsset.create.mock.calls[0]![0].data).toMatchObject({
      ownerId: OWNER,
      entityType: 'data_export',
      entityId: EXPORT,
      mimeType: 'application/zip',
      sizeBytes: BigInt(ZIP.length),
      storageKey: key,
      status: 'READY',
    });
  });

  it('a repeat for the same export answers the stored archive and writes nothing', async () => {
    const m = make();
    m.prisma.mediaAsset.findFirst.mockResolvedValue({ id: 'asset-0', sizeBytes: BigInt(99) });

    const out = await m.service.store(OWNER, EXPORT, 'x.zip', ZIP);

    expect(out).toEqual({ assetId: 'asset-0', sizeBytes: 99, created: false });
    expect(m.storage.uploadObject).not.toHaveBeenCalled();
    expect(m.prisma.mediaAsset.create).not.toHaveBeenCalled();
  });

  it('writes no row when the upload fails', async () => {
    const m = make();
    m.storage.uploadObject.mockRejectedValue(new Error('minio down'));

    await expect(m.service.store(OWNER, EXPORT, 'x.zip', ZIP)).rejects.toThrow('minio down');
    expect(m.prisma.mediaAsset.create).not.toHaveBeenCalled();
  });
});

describe('DataExportArchiveService.expire (plan 96, step 15)', () => {
  it('asks only for live archives older than seven days', async () => {
    const m = make();

    await m.service.expire(NOW);

    const where = m.prisma.mediaAsset.findMany.mock.calls[0]![0].where;
    expect(where).toEqual({
      entityType: 'data_export',
      deletedAt: null,
      createdAt: { lt: new Date('2026-12-03T12:00:00Z') },
    });
  });

  it('purges each one and keeps going past a failure', async () => {
    const m = make();
    m.prisma.mediaAsset.findMany.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }]);
    m.purger.purge
      .mockResolvedValueOnce(Result.ok())
      .mockRejectedValueOnce(new Error('db hiccup'))
      .mockResolvedValueOnce(Result.ok());

    const report = await m.service.expire(NOW);

    expect(m.purger.purge).toHaveBeenCalledTimes(3);
    expect(report).toEqual({ scanned: 3, deleted: 2, failed: 1 });
  });

  it('does nothing when no archive is due', async () => {
    const m = make();

    expect(await m.service.expire(NOW)).toEqual({ scanned: 0, deleted: 0, failed: 0 });
    expect(m.assets.findByIds).not.toHaveBeenCalled();
  });
});

describe('InternalDataExportsController (plan 96, step 15)', () => {
  const query: StoreDataExportQueryDto = { ownerId: OWNER, exportId: EXPORT, filename: 'a.zip' };

  it('stores a zip body', async () => {
    const archives = { store: jest.fn().mockResolvedValue({ assetId: 'x', sizeBytes: 1, created: true }) };
    const controller = new InternalDataExportsController(archives as never);

    await controller.store(query, { body: ZIP } as never);

    expect(archives.store).toHaveBeenCalledWith(OWNER, EXPORT, 'a.zip', ZIP);
  });

  it.each([
    ['no body (wrong content type)', {}],
    ['an empty body', Buffer.alloc(0)],
    ['something that is not a zip', Buffer.from('{"json":true}')],
  ])('refuses %s', async (_label, body) => {
    const archives = { store: jest.fn() };
    const controller = new InternalDataExportsController(archives as never);

    await expect(controller.store(query, { body } as never)).rejects.toThrow();
    expect(archives.store).not.toHaveBeenCalled();
  });
});
