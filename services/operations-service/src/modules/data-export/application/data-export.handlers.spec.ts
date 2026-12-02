import type { DataExport } from '../domain/data-export.js';
import type { IDataExportRepository } from '../domain/data-export.repository.js';
import { EraseUserDataExportsCommand } from './commands/erase-user-data-exports.command.js';
import { EraseUserDataExportsHandler } from './commands/erase-user-data-exports.handler.js';
import { RequestDataExportCommand } from './commands/request-data-export.command.js';
import { RequestDataExportHandler } from './commands/request-data-export.handler.js';
import { GetMyDataExportQuery } from './queries/get-my-data-export.query.js';
import { GetMyDataExportHandler } from './queries/get-my-data-export.handler.js';
import { SignDataExportLinkQuery } from './queries/sign-data-export-link.query.js';
import { SignDataExportLinkHandler } from './queries/sign-data-export-link.handler.js';
import { DataExportMaintenance } from './services/data-export-maintenance.js';

const USER = 'user-1';
const DAY = 86_400_000;

function exportOf(over: Partial<DataExport> = {}): DataExport {
  return {
    id: 'exp-1',
    userId: USER,
    status: 'ready',
    trigger: 'user',
    requestedAt: new Date(Date.now() - DAY),
    startedAt: new Date(Date.now() - DAY),
    finishedAt: new Date(Date.now() - DAY),
    expiresAt: new Date(Date.now() + 6 * DAY),
    archiveAssetId: 'zip-1',
    sizeBytes: 100,
    fileAssetIds: ['rec-1'],
    failure: null,
    ...over,
  };
}

function repo(over: Partial<Record<keyof IDataExportRepository, jest.Mock>> = {}) {
  return {
    request: jest.fn(),
    findById: jest.fn().mockResolvedValue(null),
    findLatest: jest.fn().mockResolvedValue(null),
    findLatestCounting: jest.fn().mockResolvedValue(null),
    claimNext: jest.fn(),
    markReady: jest.fn(),
    markFailed: jest.fn(),
    deleteByUser: jest.fn().mockResolvedValue(0),
    expireReady: jest.fn().mockResolvedValue(0),
    failStale: jest.fn().mockResolvedValue(0),
    deleteRequestedBefore: jest.fn().mockResolvedValue(0),
    ...over,
  };
}

describe('RequestDataExportHandler (plan 96, step 15)', () => {
  it('opens a request when the limit allows', async () => {
    const created = exportOf({ status: 'pending', finishedAt: null, expiresAt: null, archiveAssetId: null, fileAssetIds: [] });
    const exports = repo({
      request: jest.fn(async (_u, _t, refuseUntil: (l: DataExport | null) => Date | null) =>
        refuseUntil(null) ? { refused: { nextAllowedAt: new Date() } } : { created },
      ),
    });

    const result = await new RequestDataExportHandler(exports as never).execute(new RequestDataExportCommand(USER));

    expect(exports.request.mock.calls[0]!.slice(0, 2)).toEqual([USER, 'user']);
    expect(result.isOk).toBe(true);
    expect(result.value).toMatchObject({ id: 'exp-1', status: 'pending', filesCount: 0, failureReason: null });
  });

  it('refuses with the date the button opens again', async () => {
    const latest = exportOf({ requestedAt: new Date(Date.now() - 3 * DAY) });
    const exports = repo({
      request: jest.fn(async (_u, _t, refuseUntil: (l: DataExport | null) => Date | null) => {
        const until = refuseUntil(latest);
        return until ? { refused: { nextAllowedAt: until } } : { created: latest };
      }),
    });

    const result = await new RequestDataExportHandler(exports as never).execute(new RequestDataExportCommand(USER));

    expect(result.isFail).toBe(true);
    expect(result.error.code).toBe('EXPORT_RATE_LIMITED');
    expect(new Date(result.error.nextAllowedAt).getTime()).toBe(latest.requestedAt.getTime() + 30 * DAY);
  });
});

describe('GetMyDataExportHandler', () => {
  it('answers the newest request and when the button opens', async () => {
    const failed = exportOf({ status: 'failed', failure: { reason: 'sections_missing', services: ['ai'] } });
    const counting = exportOf({ requestedAt: new Date(Date.now() - 10 * DAY) });
    const exports = repo({
      findLatest: jest.fn().mockResolvedValue(failed),
      findLatestCounting: jest.fn().mockResolvedValue(counting),
    });

    const out = await new GetMyDataExportHandler(exports as never).execute(new GetMyDataExportQuery(USER));

    expect(out.latest).toMatchObject({ status: 'failed', failureReason: 'sections_missing' });
    expect(out.latest).not.toHaveProperty('failure');
    expect(new Date(out.nextAllowedAt!).getTime()).toBe(counting.requestedAt.getTime() + 30 * DAY);
  });

  it('nothing yet → no request, open now', async () => {
    const out = await new GetMyDataExportHandler(repo() as never).execute(new GetMyDataExportQuery(USER));
    expect(out).toEqual({ latest: null, nextAllowedAt: null });
  });
});

describe('SignDataExportLinkHandler', () => {
  const signed = { url: 'https://minio/x?sig', expiresAt: '2026-12-02T11:00:00Z' };

  function make(found: DataExport | null, sign: jest.Mock = jest.fn().mockResolvedValue(signed)) {
    const store = { sign, store: jest.fn(), discard: jest.fn() };
    const handler = new SignDataExportLinkHandler(repo({ findById: jest.fn().mockResolvedValue(found) }) as never, store as never);
    return { handler, store };
  }

  it('signs the archive itself', async () => {
    const { handler, store } = make(exportOf());
    const result = await handler.execute(new SignDataExportLinkQuery(USER, 'exp-1', null));
    expect(result.value).toEqual(signed);
    expect(store.sign).toHaveBeenCalledWith('zip-1');
  });

  it('signs a file the archive lists', async () => {
    const { handler, store } = make(exportOf());
    expect((await handler.execute(new SignDataExportLinkQuery(USER, 'exp-1', 'rec-1'))).isOk).toBe(true);
    expect(store.sign).toHaveBeenCalledWith('rec-1');
  });

  it.each([
    ['unknown request', null, null, 'NOT_FOUND'],
    ["another user's request", exportOf({ userId: 'other' }), null, 'NOT_FOUND'],
    ['a file the archive does not list', exportOf(), 'someone-elses-file', 'NOT_FOUND'],
    ['still collecting', exportOf({ status: 'collecting' }), null, 'NOT_READY'],
    ['failed', exportOf({ status: 'failed' }), null, 'NOT_READY'],
    ['expired', exportOf({ status: 'expired' }), 'rec-1', 'EXPIRED'],
    ['past its end, not yet flipped', exportOf({ expiresAt: new Date(Date.now() - 1000) }), null, 'EXPIRED'],
  ] as const)('%s → %s', async (_label, found, assetId, error) => {
    const { handler, store } = make(found as DataExport | null);
    const result = await handler.execute(new SignDataExportLinkQuery(USER, 'exp-1', assetId));
    expect(result.error).toBe(error);
    expect(store.sign).not.toHaveBeenCalled();
  });

  it('a file media no longer has → FILE_GONE; the archive itself → EXPIRED', async () => {
    const gone = jest.fn().mockResolvedValue(null);
    expect((await make(exportOf(), gone).handler.execute(new SignDataExportLinkQuery(USER, 'exp-1', 'rec-1'))).error).toBe(
      'FILE_GONE',
    );
    expect((await make(exportOf(), gone).handler.execute(new SignDataExportLinkQuery(USER, 'exp-1', null))).error).toBe(
      'EXPIRED',
    );
  });
});

describe('EraseUserDataExportsHandler', () => {
  it("deletes the user's requests", async () => {
    const exports = repo({ deleteByUser: jest.fn().mockResolvedValue(2) });
    expect(await new EraseUserDataExportsHandler(exports as never).execute(new EraseUserDataExportsCommand(USER))).toBe(2);
    expect(exports.deleteByUser).toHaveBeenCalledWith(USER);
  });
});

describe('DataExportMaintenance', () => {
  it('expires, fails cut-off collections after 15 minutes and deletes rows past 90 days', async () => {
    const now = new Date('2026-12-02T12:00:00Z');
    const exports = repo({
      expireReady: jest.fn().mockResolvedValue(1),
      failStale: jest.fn().mockResolvedValue(2),
      deleteRequestedBefore: jest.fn().mockResolvedValue(3),
    });

    const report = await new DataExportMaintenance(exports as never).run(now);

    expect(report).toEqual({ expired: 1, interrupted: 2, deleted: 3 });
    expect(exports.expireReady).toHaveBeenCalledWith(now);
    expect(exports.failStale).toHaveBeenCalledWith(new Date('2026-12-02T11:45:00Z'), now);
    expect(exports.deleteRequestedBefore).toHaveBeenCalledWith(new Date('2026-09-03T12:00:00Z'));
  });
});
