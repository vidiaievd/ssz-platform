import { ExportUserDataHandler } from '../../../../src/modules/user-data-export/application/queries/export-user-data.handler.js';
import { ExportUserDataQuery } from '../../../../src/modules/user-data-export/application/queries/export-user-data.query.js';
import { UserDataExportPrismaReader } from '../../../../src/modules/user-data-export/infrastructure/persistence/user-data-export.prisma.reader.js';

// Plan 96, step 14.

const at = new Date('2026-11-01T10:00:00Z');

function asset(over: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    ownerId: 'u1',
    entityType: 'submission_recording',
    entityId: 'attempt-1',
    mimeType: 'audio/webm',
    sizeBytes: 48_000n,
    storageKey: 'recordings/u1/a1.webm',
    originalFilename: 'take.webm',
    status: 'READY',
    uploadedAt: at,
    createdAt: at,
    updatedAt: at,
    deletedAt: null,
    durationMs: 3200,
    peaks: [0.1, 0.5],
    origin: 'UPLOAD',
    synthesis: null,
    supersededAt: null,
    supersededBy: null,
    ...over,
  };
}

function setup(rows: unknown[]) {
  const prisma = { mediaAsset: { findMany: jest.fn().mockResolvedValue(rows) } };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('answers an empty section for a user who owns nothing', async () => {
    const { prisma, reader } = setup([]);

    expect(await reader.read('u1')).toEqual({ sections: { files: [] }, assets: [] });
    expect(prisma.mediaAsset.findMany).toHaveBeenCalledWith({ where: { ownerId: 'u1' }, orderBy: { createdAt: 'asc' } });
  });

  it('lists every owned file without storage keys and links the fetchable ones', async () => {
    const { reader } = setup([
      asset(),
      asset({ id: 'a2', status: 'PENDING_UPLOAD', originalFilename: null }),
      asset({ id: 'a3', deletedAt: at }),
      asset({ id: 'a4', entityType: 'data_export' }),
      asset({ id: 'a5', entityType: null, originalFilename: null, status: 'UPLOADED' }),
    ]);

    const content = await reader.read('u1');

    expect(content.sections.files).toHaveLength(5);
    expect(content.sections.files[0]).toEqual({
      assetId: 'a1',
      kind: 'submission_recording',
      attachedTo: 'attempt-1',
      mimeType: 'audio/webm',
      sizeBytes: 48000,
      originalFilename: 'take.webm',
      status: 'READY',
      origin: 'UPLOAD',
      durationMs: 3200,
      uploadedAt: at,
      createdAt: at,
      supersededAt: null,
      deletedAt: null,
    });
    expect(JSON.stringify(content.sections)).not.toContain('recordings/u1');
    expect(content.assets).toEqual([
      { assetId: 'a1', section: 'files', kind: 'submission_recording', createdAt: at.toISOString(), label: 'take.webm' },
      { assetId: 'a5', section: 'files', kind: 'upload', createdAt: at.toISOString() },
    ]);
  });
});

describe('ExportUserDataHandler', () => {
  it("wraps the reader's rows into media's section", async () => {
    const reader = { read: jest.fn().mockResolvedValue({ sections: { files: [] }, assets: [] }) };

    const section = await new ExportUserDataHandler(reader).execute(new ExportUserDataQuery('u1'));

    expect(reader.read).toHaveBeenCalledWith('u1');
    expect(section).toMatchObject({ service: 'media', formatVersion: 1, userId: 'u1', sections: { files: [] }, assets: [] });
  });
});
