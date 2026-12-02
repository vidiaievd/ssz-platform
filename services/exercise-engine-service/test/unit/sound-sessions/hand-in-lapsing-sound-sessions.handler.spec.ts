import { jest } from '@jest/globals';
import { Result } from '../../../src/shared/kernel/result.js';
import { HandInLapsingSoundSessionsHandler } from '../../../src/modules/sound-sessions/application/commands/hand-in-lapsing-sound-sessions/hand-in-lapsing-sound-sessions.handler.js';
import { HandInLapsingSoundSessionsCommand } from '../../../src/modules/sound-sessions/application/commands/hand-in-lapsing-sound-sessions/hand-in-lapsing-sound-sessions.command.js';
import { SubmitSoundSessionCommand } from '../../../src/modules/sound-sessions/application/commands/submit-sound-session/submit-sound-session.command.js';
import { AbandonAttemptCommand } from '../../../src/modules/attempts/application/commands/abandon-attempt/abandon-attempt.command.js';
import {
  sessionHasEvidence,
  type SessionState,
  type SoundProgress,
} from '../../../src/modules/sound-sessions/domain/session-step.js';

const NOW = new Date('2026-12-02T12:00:00.000Z');
const AHEAD = 15 * 60_000;
const USER = '11111111-1111-4111-8111-111111111111';

function sound(atomId: string, passes: number, fails: number, status: SoundProgress['status'] = 'open'): SoundProgress {
  return { atomId, at: 0, elements: [], passes, fails, status };
}

function state(over: Partial<SessionState> = {}): SessionState {
  return { phase: 'drill', doneReason: null, diagnostic: [], sounds: [], takes: 0, ...over };
}

/** Rated GOOD: a pass and no miss. */
const RATED = state({ sounds: [sound('nb:kj', 1, 0)], takes: 1 });
/** Nothing rated, but the diagnostic heard a weak family — a flag to hand in. */
const FLAGGED = state({
  phase: 'diagnostic',
  diagnostic: [{ atomId: 'nb:sj', takes: 1, status: 'weak' }],
});
/** Left before the first take. */
const EMPTY = state({ sounds: [sound('nb:kj', 0, 0)] });
/** One noisy miss rates nothing. */
const ONE_MISS = state({ sounds: [sound('nb:kj', 0, 1)], takes: 1 });

describe('sessionHasEvidence', () => {
  it.each<[string, SessionState, boolean]>([
    ['a rated sound', RATED, true],
    ['a weak family of the diagnostic', FLAGGED, true],
    ['a weak sound heard on the way', state({ incidental: ['nb:y'] }), true],
    ['no take at all', EMPTY, false],
    ['a single miss', ONE_MISS, false],
    ['a diagnostic with nothing weak', state({ diagnostic: [{ atomId: 'nb:sj', takes: 1, status: 'strong' }] }), false],
  ])('%s → %s', (_name, s, expected) => {
    expect(sessionHasEvidence(s)).toBe(expected);
  });
});

function setup(
  over: {
    due?: Array<{ attemptId: string; userId: string; state: SessionState | 'broken' }>;
    handIn?: unknown;
    abandon?: unknown;
  } = {},
) {
  const due = over.due ?? [];
  const attempts = {
    findOpenOnProbesExpiring: jest.fn(async (..._args: unknown[]) =>
      due.map(({ attemptId, userId }) => ({ attemptId, userId })),
    ),
  };
  const sessions = {
    load: jest.fn(async (attemptId: string) => {
      const entry = due.find((d) => d.attemptId === attemptId)!;
      if (entry.state === 'broken') return Result.fail({ code: 'SESSION_BROKEN', detail: 'no state' });
      return Result.ok({ attempt: { id: attemptId }, probe: {}, plan: {}, state: entry.state });
    }),
  };
  const commandBus = {
    execute: jest.fn(async (command: unknown) => {
      if (command instanceof SubmitSoundSessionCommand) return over.handIn ?? Result.ok({ attemptId: command.attemptId });
      if (command instanceof AbandonAttemptCommand) return over.abandon ?? Result.ok();
      throw new Error('unexpected command');
    }),
  };
  // One pass at a time, as the advisory lock: a pass begun while another runs does nothing.
  let held = false;
  const lock = {
    run: jest.fn(async (work: () => Promise<void>) => {
      if (held) return false;
      held = true;
      try {
        await work();
        return true;
      } finally {
        held = false;
      }
    }),
  };
  const handler = new HandInLapsingSoundSessionsHandler(commandBus as any, attempts as any, lock as any, sessions as any);
  return { handler, attempts, commandBus, lock, sessions };
}

const run = (handler: HandInLapsingSoundSessionsHandler, limit = 50) =>
  handler.execute(new HandInLapsingSoundSessionsCommand(NOW, AHEAD, limit));

describe('HandInLapsingSoundSessionsHandler (plan 96, step 6)', () => {
  it('asks for open sessions whose probe runs out within the window', async () => {
    const { handler, attempts } = setup();
    await run(handler, 25);
    expect(attempts.findOpenOnProbesExpiring).toHaveBeenCalledWith(
      'sound_session',
      NOW,
      new Date(NOW.getTime() + AHEAD),
      25,
    );
  });

  it('hands in a session with a rated sound or a flag by the learner’s own «Сдать»', async () => {
    const { handler, commandBus } = setup({
      due: [
        { attemptId: 'a-rated', userId: USER, state: RATED },
        { attemptId: 'a-flagged', userId: USER, state: FLAGGED },
      ],
    });
    const result = await run(handler);
    expect(commandBus.execute.mock.calls.map(([c]) => c)).toEqual([
      new SubmitSoundSessionCommand('a-rated', USER, 'en'),
      new SubmitSoundSessionCommand('a-flagged', USER, 'en'),
    ]);
    expect(result).toEqual({ ran: true, handedIn: 2, abandoned: 0, failed: 0 });
  });

  it('abandons a session with nothing to hand in', async () => {
    const { handler, commandBus } = setup({
      due: [
        { attemptId: 'a-empty', userId: USER, state: EMPTY },
        { attemptId: 'a-miss', userId: USER, state: ONE_MISS },
      ],
    });
    const result = await run(handler);
    expect(commandBus.execute.mock.calls.map(([c]) => c)).toEqual([
      new AbandonAttemptCommand('a-empty', USER),
      new AbandonAttemptCommand('a-miss', USER),
    ]);
    expect(result).toEqual({ ran: true, handedIn: 0, abandoned: 2, failed: 0 });
  });

  it('a hand-in refused (already handed in by the learner, a store failure) is left as it is, never abandoned', async () => {
    const { handler, commandBus } = setup({
      due: [{ attemptId: 'a-closed', userId: USER, state: RATED }],
      handIn: Result.fail({ code: 'SESSION_CLOSED' }),
    });
    const result = await run(handler);
    expect(commandBus.execute.mock.calls.map(([c]) => (c as object).constructor.name)).toEqual([
      'SubmitSoundSessionCommand',
    ]);
    expect(result).toEqual({ ran: true, handedIn: 0, abandoned: 0, failed: 1 });
  });

  it('an unreadable session is left for the learner’s next start, and the pass goes on', async () => {
    const { handler, commandBus } = setup({
      due: [
        { attemptId: 'a-broken', userId: USER, state: 'broken' },
        { attemptId: 'a-rated', userId: USER, state: RATED },
      ],
    });
    const result = await run(handler);
    expect(commandBus.execute.mock.calls.map(([c]) => c)).toEqual([new SubmitSoundSessionCommand('a-rated', USER, 'en')]);
    expect(result).toEqual({ ran: true, handedIn: 1, abandoned: 0, failed: 1 });
  });

  it('a failed abandon is counted, not thrown', async () => {
    const { handler } = setup({
      due: [{ attemptId: 'a-empty', userId: USER, state: EMPTY }],
      abandon: Result.fail({ code: 'ATTEMPT_NOT_FOUND' }),
    });
    expect(await run(handler)).toEqual({ ran: true, handedIn: 0, abandoned: 0, failed: 1 });
  });

  it('two passes at once: the second does nothing while the first holds the lock', async () => {
    const { handler, commandBus, attempts } = setup({ due: [{ attemptId: 'a-rated', userId: USER, state: RATED }] });
    const [first, second] = await Promise.all([run(handler), run(handler)]);
    expect(first).toEqual({ ran: true, handedIn: 1, abandoned: 0, failed: 0 });
    expect(second).toEqual({ ran: false, handedIn: 0, abandoned: 0, failed: 0 });
    expect(attempts.findOpenOnProbesExpiring).toHaveBeenCalledTimes(1);
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
  });

  it('two passes in a row: a session handed in by the first is not met by the second', async () => {
    const open = new Set(['a-rated']);
    const { handler, commandBus, attempts } = setup({ due: [{ attemptId: 'a-rated', userId: USER, state: RATED }] });
    // The query reads only open attempts: once handed in, the row is no longer `in_progress`.
    attempts.findOpenOnProbesExpiring.mockImplementation(async () =>
      [...open].map((attemptId) => ({ attemptId, userId: USER })),
    );
    commandBus.execute.mockImplementation(async (command: unknown) => {
      if (command instanceof SubmitSoundSessionCommand) {
        if (!open.delete(command.attemptId)) return Result.fail({ code: 'SESSION_CLOSED' });
        return Result.ok({ attemptId: command.attemptId });
      }
      throw new Error('unexpected command');
    });
    expect(await run(handler)).toMatchObject({ handedIn: 1 });
    expect(await run(handler)).toEqual({ ran: true, handedIn: 0, abandoned: 0, failed: 0 });
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
  });
});
