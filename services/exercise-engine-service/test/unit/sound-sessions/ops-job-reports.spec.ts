import { jest } from '@jest/globals';
import { SoundSessionSweepJob } from '../../../src/modules/sound-sessions/presentation/jobs/sound-session-sweep.job.js';
import { AiVerdictTermJob } from '../../../src/modules/ai-drafts/presentation/jobs/ai-verdict-term.job.js';

type Execute = (command: unknown) => Promise<unknown>;
type Report = (job: string, run: unknown) => Promise<boolean>;

function deps(execute: Execute) {
  return {
    commandBus: { execute: jest.fn<Execute>(execute) },
    reporter: { report: jest.fn<Report>(async () => true) },
    config: {
      get: () => ({ intervalMs: 60_000, aheadMs: 120_000, batch: 10 }),
    },
  };
}

describe('engine job reports (plan 96, step 17)', () => {
  it('sound_session_sweep: counts, failed when a session was left, nothing when another instance held it', async () => {
    const d = deps(async () => ({ ran: true, handedIn: 1, abandoned: 2, failed: 1 }));
    await new SoundSessionSweepJob(d.commandBus as never, d.config as never, d.reporter as never).runOnce();
    expect(d.reporter.report).toHaveBeenCalledWith(
      'sound_session_sweep',
      expect.objectContaining({ outcome: 'failed', quiet: false, summary: { handedIn: 1, abandoned: 2, failed: 1 } }),
    );

    const held = deps(async () => ({ ran: false, handedIn: 0, abandoned: 0, failed: 0 }));
    await new SoundSessionSweepJob(held.commandBus as never, held.config as never, held.reporter as never).runOnce();
    expect(held.reporter.report).not.toHaveBeenCalled();
  });

  it('ai_verdict_term: quiet without acceptances, a crash is failed', async () => {
    const d = deps(async () => ({ accepted: 0, skipped: 3 }));
    await new AiVerdictTermJob(d.commandBus as never, d.config as never, d.reporter as never).runOnce();
    expect(d.reporter.report).toHaveBeenCalledWith(
      'ai_verdict_term',
      expect.objectContaining({ quiet: true, summary: { accepted: 0, skipped: 3 } }),
    );

    const crashed = deps(async () => {
      throw new Error('db down');
    });
    await new AiVerdictTermJob(crashed.commandBus as never, crashed.config as never, crashed.reporter as never).runOnce();
    expect(crashed.reporter.report).toHaveBeenCalledWith(
      'ai_verdict_term',
      expect.objectContaining({ outcome: 'failed', error: 'db down' }),
    );
  });
});
