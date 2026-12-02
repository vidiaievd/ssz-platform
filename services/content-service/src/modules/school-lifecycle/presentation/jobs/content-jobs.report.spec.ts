// The package exports only an ESM entry, which this CommonJS jest cannot resolve; the operations
// contract has no imports of its own, so its source stands in for the package.
jest.mock(
  '@ssz/contracts',
  () =>
    jest.requireActual('../../../../../../../packages/contracts/src/events/operations/index.ts'),
  { virtual: true },
);

import { ContentShareExpiryCron } from '../../../content-share/infrastructure/cron/content-share-expiry.cron.js';
import { ContentCleanupJob } from './content-cleanup.job.js';

function cleanup(result: unknown) {
  const commandBus = {
    execute: jest.fn(() =>
      result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
    ),
  };
  const reporter = { report: jest.fn().mockResolvedValue(true) };
  const config = { get: () => ({ cleanupIntervalMs: 60_000 }) };
  return { job: new ContentCleanupJob(commandBus as never, config as never, reporter), reporter };
}

describe('content job reports (plan 96, step 17)', () => {
  it('content_cleanup: counts of both passes; quiet when nothing went', async () => {
    const quiet = cleanup({
      ran: true,
      purgesRetried: 0,
      purgesFailed: 0,
      obsolete: { courses: 2, deletedCourses: 0, deletedOther: 0, failedOwners: 0 },
    });
    await quiet.job.runOnce();
    expect(quiet.reporter.report).toHaveBeenCalledWith(
      'content_cleanup',
      expect.objectContaining({
        quiet: true,
        outcome: 'ok',
        summary: expect.objectContaining({ obsoleteCourses: 2 }),
      }),
    );

    const failing = cleanup({ ran: true, purgesRetried: 1, purgesFailed: 1 });
    await failing.job.runOnce();
    expect(failing.reporter.report).toHaveBeenCalledWith(
      'content_cleanup',
      expect.objectContaining({ quiet: false, outcome: 'failed' }),
    );
  });

  it('content_cleanup: a run held by another instance is not reported, a crash is', async () => {
    const held = cleanup({ ran: false, purgesRetried: 0, purgesFailed: 0 });
    await held.job.runOnce();
    expect(held.reporter.report).not.toHaveBeenCalled();

    const crashed = cleanup(new Error('db down'));
    await crashed.job.runOnce();
    expect(crashed.reporter.report).toHaveBeenCalledWith(
      'content_cleanup',
      expect.objectContaining({ outcome: 'failed', error: 'db down' }),
    );
  });

  it('content_share_expiry: revoked shares and errors, a crash is failed', async () => {
    const share = (ok: boolean) => ({ id: 's', revoke: () => ({ isFail: !ok, error: 'x' }) });
    const repo = {
      findExpiredAndNotRevoked: jest.fn().mockResolvedValue([share(true), share(false)]),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const reporter = { report: jest.fn().mockResolvedValue(true) };
    const cron = new ContentShareExpiryCron(repo as never, reporter);
    await cron.expireShares();
    expect(reporter.report).toHaveBeenCalledWith(
      'content_share_expiry',
      expect.objectContaining({ outcome: 'failed', summary: { found: 2, revoked: 1, errors: 1 } }),
    );

    repo.findExpiredAndNotRevoked.mockResolvedValueOnce([]);
    await cron.expireShares();
    expect(reporter.report).toHaveBeenLastCalledWith(
      'content_share_expiry',
      expect.objectContaining({ quiet: true, outcome: 'ok' }),
    );

    repo.findExpiredAndNotRevoked.mockRejectedValueOnce(new Error('db down'));
    await expect(cron.expireShares()).resolves.toBeUndefined();
    expect(reporter.report).toHaveBeenLastCalledWith(
      'content_share_expiry',
      expect.objectContaining({ outcome: 'failed' }),
    );
  });
});
