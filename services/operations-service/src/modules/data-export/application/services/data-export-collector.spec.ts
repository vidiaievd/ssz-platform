import { inflateRawSync } from 'node:zlib';
import {
  USER_DATA_SERVICES,
  userDataExportSection,
  type UserDataExportSection,
  type UserDataService,
} from '@ssz/contracts';
import type { DataExport } from '../../domain/data-export.js';
import { DataExportCollector } from './data-export-collector.js';

const USER = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-02T10:00:00Z');

const request: DataExport = {
  id: 'exp-1',
  userId: USER,
  status: 'collecting',
  trigger: 'user',
  requestedAt: NOW,
  startedAt: NOW,
  finishedAt: null,
  expiresAt: null,
  archiveAssetId: null,
  sizeBytes: null,
  fileAssetIds: [],
  failure: null,
};

function sectionOf(service: UserDataService): UserDataExportSection {
  if (service === 'auth') {
    return userDataExportSection('auth', USER, { sections: { account: [{ email: 'learner@example.test' }] }, assets: [] });
  }
  if (service === 'exercise-engine') {
    return userDataExportSection(service, USER, {
      sections: { attempts: [{ id: 'a1' }] },
      assets: [{ assetId: 'rec-1', section: 'attempts', kind: 'submission_recording', createdAt: '2026-11-01T00:00:00Z' }],
    });
  }
  if (service === 'media') {
    return userDataExportSection(service, USER, {
      sections: { files: [{ assetId: 'rec-1' }] },
      assets: [{ assetId: 'rec-1', section: 'files', kind: 'submission_recording', createdAt: '2026-11-01T00:00:00Z' }],
    });
  }
  return userDataExportSection(service, USER, { sections: {}, assets: [] });
}

/** Names of the files in a zip, read from its central directory. */
function zipNames(archive: Buffer): string[] {
  const eocd = archive.length - 22;
  let at = archive.readUInt32LE(eocd + 16);
  const names: string[] = [];
  for (let i = 0; i < archive.readUInt16LE(eocd + 10); i++) {
    const nameLength = archive.readUInt16LE(at + 28);
    names.push(archive.subarray(at + 46, at + 46 + nameLength).toString('utf8'));
    at += 46 + nameLength;
  }
  return names;
}

/** One file of the zip, inflated. */
function zipFile(archive: Buffer, wanted: string): string {
  const eocd = archive.length - 22;
  let at = archive.readUInt32LE(eocd + 16);
  for (let i = 0; i < archive.readUInt16LE(eocd + 10); i++) {
    const nameLength = archive.readUInt16LE(at + 28);
    const name = archive.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    if (name === wanted) {
      const local = archive.readUInt32LE(at + 42);
      const start = local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28);
      return inflateRawSync(archive.subarray(start, start + archive.readUInt32LE(at + 20))).toString('utf8');
    }
    at += 46 + nameLength;
  }
  throw new Error(`${wanted} not in the archive`);
}

function make() {
  const exports = {
    markReady: jest.fn().mockResolvedValue(true),
    markFailed: jest.fn().mockResolvedValue(true),
  };
  const source = {
    fetch: jest.fn(async (service: UserDataService, _userId: string, _email: string | null) => sectionOf(service)),
  };
  const store = {
    store: jest.fn().mockResolvedValue({ assetId: 'zip-1', sizeBytes: 1234 }),
    sign: jest.fn(),
    discard: jest.fn().mockResolvedValue(undefined),
  };
  const collector = new DataExportCollector(
    exports as never,
    source as never,
    store as never,
    { linkBaseUrl: 'https://app.example.test/' },
  );
  return { collector, exports, source, store };
}

describe('DataExportCollector (plan 96, step 15)', () => {
  it('asks all twelve services, auth first, and passes the address to notification and organization only', async () => {
    const m = make();

    await m.collector.collect(request, () => NOW);

    expect(m.source.fetch.mock.calls[0]).toEqual(['auth', USER, null]);
    const asked = m.source.fetch.mock.calls.map(([s]) => s).sort();
    expect(asked).toEqual([...USER_DATA_SERVICES].sort());
    for (const [service, , email] of m.source.fetch.mock.calls) {
      const byEmail = service === 'notification' || service === 'organization';
      expect(email).toBe(byEmail ? 'learner@example.test' : null);
    }
  });

  it('stores one zip with every section and marks the request ready with the event', async () => {
    const m = make();

    expect(await m.collector.collect(request, () => NOW)).toBe('ready');

    const [owner, exportId, filename, zip] = m.store.store.mock.calls[0]!;
    expect([owner, exportId, filename]).toEqual([USER, 'exp-1', 'ssz-data-export-2026-12-02.zip']);
    expect(zipNames(zip)).toEqual([
      'README.md',
      ...USER_DATA_SERVICES.map((s) => `data/${s}.json`),
      'files.json',
    ]);
    const links = JSON.parse(zipFile(zip, 'files.json'));
    expect(links).toEqual([
      expect.objectContaining({
        assetId: 'rec-1',
        service: 'exercise-engine',
        link: 'https://app.example.test/api/security/data-export/exp-1/files/rec-1',
      }),
    ]);

    expect(m.exports.markReady).toHaveBeenCalledWith(
      'exp-1',
      {
        archiveAssetId: 'zip-1',
        sizeBytes: 1234,
        fileAssetIds: ['rec-1'],
        finishedAt: NOW,
        expiresAt: new Date('2026-12-09T10:00:00Z'),
      },
      { exportId: 'exp-1', userId: USER, expiresAt: '2026-12-09T10:00:00.000Z' },
    );
  });

  it('retries a section once and goes on when the second try answers', async () => {
    const m = make();
    let failedOnce = false;
    m.source.fetch.mockImplementation(async (service: UserDataService) => {
      if (service === 'learning' && !failedOnce) {
        failedOnce = true;
        throw new Error('HTTP 503');
      }
      return sectionOf(service);
    });

    expect(await m.collector.collect(request, () => NOW)).toBe('ready');
    expect(m.source.fetch.mock.calls.filter(([s]) => s === 'learning')).toHaveLength(2);
  });

  it('fails the whole request, with no archive, when a section does not come twice', async () => {
    const m = make();
    m.source.fetch.mockImplementation(async (service: UserDataService) => {
      if (service === 'ai' || service === 'scheduling') throw new Error('timeout');
      return sectionOf(service);
    });

    expect(await m.collector.collect(request, () => NOW)).toBe('failed');
    expect(m.store.store).not.toHaveBeenCalled();
    expect(m.exports.markReady).not.toHaveBeenCalled();
    const [, failure] = m.exports.markFailed.mock.calls[0]!;
    expect(failure.reason).toBe('sections_missing');
    expect([...failure.services].sort()).toEqual(['ai', 'scheduling']);
  });

  it('without auth asks nobody else (the address is unknown)', async () => {
    const m = make();
    m.source.fetch.mockRejectedValue(new Error('down'));

    expect(await m.collector.collect(request, () => NOW)).toBe('failed');
    expect(m.source.fetch.mock.calls.every(([s]) => s === 'auth')).toBe(true);
    expect(m.exports.markFailed.mock.calls[0]![1]).toEqual({ reason: 'sections_missing', services: ['auth'] });
  });

  it('a section answered for someone else counts as missing', async () => {
    const m = make();
    m.source.fetch.mockImplementation(async (service: UserDataService) =>
      service === 'content' ? { ...sectionOf(service), userId: 'someone-else' } : sectionOf(service),
    );

    expect(await m.collector.collect(request, () => NOW)).toBe('failed');
    expect(m.exports.markFailed.mock.calls[0]![1].services).toEqual(['content']);
  });

  it('fails when media does not keep the archive', async () => {
    const m = make();
    m.store.store.mockRejectedValue(new Error('HTTP 500'));

    expect(await m.collector.collect(request, () => NOW)).toBe('failed');
    expect(m.exports.markFailed.mock.calls[0]![1]).toEqual({ reason: 'archive_not_stored' });
  });

  it('discards the archive when the request vanished meanwhile (account deleted)', async () => {
    const m = make();
    m.exports.markReady.mockResolvedValue(false);

    expect(await m.collector.collect(request, () => NOW)).toBe('cancelled');
    expect(m.store.discard).toHaveBeenCalledWith('zip-1', USER);
  });
});
