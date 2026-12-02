import { EntitlementRefreshJob } from './entitlement-refresh.job.js';

function make(execute: () => Promise<number>) {
  const reporter = { report: jest.fn().mockResolvedValue(true) };
  const config = { get: () => ({ entitlementRefreshIntervalMs: 60_000 }) };
  const job = new EntitlementRefreshJob({ execute: jest.fn(execute) } as never, config as never, reporter);
  return { job, reporter };
}

describe('EntitlementRefreshJob — job report (plan 96, step 17)', () => {
  it('reports the accounts refreshed; quiet when none', async () => {
    const busy = make(() => Promise.resolve(3));
    await busy.job.runOnce();
    expect(busy.reporter.report).toHaveBeenCalledWith(
      'entitlement_refresh',
      expect.objectContaining({ quiet: false, summary: { refreshed: 3 } }),
    );

    const idle = make(() => Promise.resolve(0));
    await idle.job.runOnce();
    expect(idle.reporter.report).toHaveBeenCalledWith('entitlement_refresh', expect.objectContaining({ quiet: true }));
  });

  it('a failed run is reported as failed', async () => {
    const failing = make(() => Promise.reject(new Error('db down')));
    await failing.job.runOnce();
    expect(failing.reporter.report).toHaveBeenCalledWith(
      'entitlement_refresh',
      expect.objectContaining({ outcome: 'failed', error: 'db down' }),
    );
  });
});
