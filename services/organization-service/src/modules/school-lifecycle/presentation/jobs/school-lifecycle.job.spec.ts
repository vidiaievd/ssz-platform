import { jest } from '@jest/globals';
import { SchoolLifecycleJob } from './school-lifecycle.job.js';

type Execute = (command: unknown) => Promise<unknown>;
type Report = (job: string, run: Record<string, unknown>) => Promise<boolean>;

function make(execute: Execute) {
  const commandBus = { execute: jest.fn<Execute>(execute) };
  const reporter = { report: jest.fn<Report>(async () => true) };
  const config = { get: () => 60_000 };
  const job = new SchoolLifecycleJob(commandBus as never, config as never, reporter as never);
  return { job, reporter };
}

describe('SchoolLifecycleJob — job report (plan 96, step 17)', () => {
  it('reports a run with its counts; quiet when nothing moved', async () => {
    const quiet = make(async () => ({ ran: true, closed: 0, purged: 0, reminded: 0, failed: 0 }));
    await quiet.job.runOnce();
    expect(quiet.reporter.report).toHaveBeenCalledWith(
      'school_lifecycle',
      expect.objectContaining({ quiet: true, outcome: 'ok', summary: { closed: 0, purged: 0, reminded: 0, failed: 0 } }),
    );

    const busy = make(async () => ({ ran: true, closed: 1, purged: 0, reminded: 2, failed: 1 }));
    await busy.job.runOnce();
    expect(busy.reporter.report).toHaveBeenCalledWith(
      'school_lifecycle',
      expect.objectContaining({ quiet: false, outcome: 'failed', error: '1 school(s) failed' }),
    );
  });

  it('a run another replica held is not reported; a crash is', async () => {
    const held = make(async () => ({ ran: false, closed: 0, purged: 0, reminded: 0, failed: 0 }));
    await held.job.runOnce();
    expect(held.reporter.report).not.toHaveBeenCalled();

    const crashed = make(async () => {
      throw new Error('db down');
    });
    await crashed.job.runOnce();
    expect(crashed.reporter.report).toHaveBeenCalledWith(
      'school_lifecycle',
      expect.objectContaining({ outcome: 'failed', error: 'db down' }),
    );
  });
});
