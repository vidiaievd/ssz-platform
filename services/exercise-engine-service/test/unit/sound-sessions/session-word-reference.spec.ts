import { jest } from '@jest/globals';
import { Result } from '../../../src/shared/kernel/result.js';
import { ProbeTask } from '../../../src/modules/probes/domain/entities/probe-task.entity.js';
import { SoundSessionLoader } from '../../../src/modules/sound-sessions/application/session-loader.js';
import { GetSessionWordReferenceHandler } from '../../../src/modules/sound-sessions/application/queries/get-session-word-reference/get-session-word-reference.handler.js';
import { GetSessionWordReferenceQuery } from '../../../src/modules/sound-sessions/application/queries/get-session-word-reference/get-session-word-reference.query.js';
import { planSession, sessionWords, type SessionPlan } from '../../../src/modules/sound-sessions/domain/session-plan.js';
import { startState } from '../../../src/modules/sound-sessions/domain/session-step.js';
import { toContent } from '../../../src/modules/sound-sessions/domain/sound-session-template.js';
import {
  TrainerNeighbourError,
  type WordReferenceAnswer,
} from '../../../src/shared/application/ports/pronunciation-trainer.port.js';
import { first, material, noRecord } from './fixtures.js';

// Plan 91, П-23 (OQ-143 (б)): the «Слово» button of a pronunciation session — the reading
// trainer's reference of the word alone, asked only for a word of the learner's own session.

const USER = '11111111-1111-4111-8111-111111111111';
const ATTEMPT = 'attempt-1';

const plans = {
  diagnostic: () => planSession({ material: material(), learner: noRecord, rand: first }) as SessionPlan,
  kj: () => planSession({ material: material(), learner: noRecord, chosen: 'nb:kj', rand: first }) as SessionPlan,
  tone: () => planSession({ material: material(), learner: noRecord, chosen: 'nb:tone', rand: first }) as SessionPlan,
};

const OK: WordReferenceAnswer = {
  status: 'ok',
  assetId: 'ref-kino',
  voice: 'nb-NO-FinnNeural',
  durationMs: 520,
  peaks: [0.2, 1],
  sounds: [{ symbol: 'ç', startMs: 0, durationMs: 90 }],
  tone: null,
};

function setup(plan: SessionPlan, answer: WordReferenceAnswer | 'down' = OK, over: { userId?: string; status?: string } = {}) {
  const probe = ProbeTask.create({
    userId: USER,
    subject: { atomType: 'sound', atomId: 'nb:kj' },
    requiredModality: 'production',
    definition: {
      templateCode: 'sound_session',
      targetLanguage: plan.language,
      difficultyLevel: 'A1',
      content: toContent(plan),
      expectedAnswers: null,
      answerCheckSettings: null,
      instruction: null,
    },
    ttlSeconds: 3600,
    now: new Date(),
  });
  const attempt = {
    id: ATTEMPT,
    exerciseId: probe.id,
    userId: over.userId ?? USER,
    templateCode: 'sound_session',
    status: over.status ?? 'IN_PROGRESS',
    sessionState: startState(plan),
  };
  const attempts = { findById: jest.fn(async (id: string) => (id === ATTEMPT ? attempt : null)) };
  const probes = { findById: jest.fn(async (id: string) => (id === probe.id ? probe : null)) };
  const references = {
    reference: jest.fn(async () =>
      answer === 'down' ? Result.fail(new TrainerNeighbourError(503, 'down')) : Result.ok(answer),
    ),
  };
  const media = {
    describe: jest.fn(),
    playback: jest.fn(async (ids: string[]) =>
      Result.ok(ids.map((id) => ({ id, url: `https://s3/${id}`, mimeType: 'audio/wav', expiresAt: 'soon', durationMs: 520 }))),
    ),
  };
  const handler = new GetSessionWordReferenceHandler(
    new SoundSessionLoader(attempts as any, probes as any),
    references as any,
    media as any,
  );
  const run = (word: string) => handler.execute(new GetSessionWordReferenceQuery(ATTEMPT, USER, word));
  return { run, references, media };
}

describe('sessionWords', () => {
  it('a chosen sound: its ladder words (word, second word) and the carrier words of its line', () => {
    expect([...sessionWords(plans.kj())].sort()).toEqual(['kino', 'kjenner', 'kjøpe']);
  });

  it('a toneme: both words of a pair', () => {
    expect(sessionWords(plans.tone())).toEqual(new Set(['jente', 'fisken', 'fiske']));
  });

  it('the diagnostic: its words and every candidate ladder', () => {
    const words = sessionWords(plans.diagnostic());
    for (const w of ['kjenne', 'skjorte', 'tak', 'takk', 'jente', 'lys', 'kjenner']) expect(words.has(w)).toBe(true);
  });
});

describe('GetSessionWordReferenceHandler', () => {
  it('a word of the session: the reference with a link signed now', async () => {
    const s = setup(plans.kj());
    const result = await s.run('Kino');
    expect(s.references.reference).toHaveBeenCalledWith('nb', 'kino');
    expect(s.media.playback).toHaveBeenCalledWith(['ref-kino']);
    expect(result.value).toEqual({
      status: 'ok',
      word: 'kino',
      voice: 'nb-NO-FinnNeural',
      clipUrl: 'https://s3/ref-kino',
      expiresAt: 'soon',
      durationMs: 520,
      peaks: [0.2, 1],
      sounds: [{ symbol: 'ç', startMs: 0, durationMs: 90 }],
      tone: null,
    });
  });

  it('no reference for the word: `none` with why, nothing signed', async () => {
    const s = setup(plans.tone(), { status: 'rejected', reason: 'tone_mismatch', tone: 2 });
    const result = await s.run('jente');
    expect(result.value).toEqual({ status: 'none', word: 'jente', reason: 'tone_mismatch', tone: 2 });
    expect(s.media.playback).not.toHaveBeenCalled();
  });

  it('a word the session does not say: refused before media is asked — the platform pays', async () => {
    const s = setup(plans.kj());
    const result = await s.run('hund');
    expect(result.error).toEqual({ code: 'WORD_NOT_IN_SESSION' });
    expect(s.references.reference).not.toHaveBeenCalled();
  });

  it('media away: REFERENCE_UNAVAILABLE', async () => {
    const s = setup(plans.kj(), 'down');
    expect((await s.run('kino')).error).toEqual({ code: 'REFERENCE_UNAVAILABLE' });
  });

  it("another learner's session is not found", async () => {
    const s = setup(plans.kj(), OK, { userId: 'someone-else' });
    expect((await s.run('kino')).error).toEqual({ code: 'SESSION_NOT_FOUND' });
  });

  it('a handed-in session still answers — the learner looks back at a step', async () => {
    const s = setup(plans.kj(), OK, { status: 'SCORED' });
    expect((await s.run('kino')).value).toMatchObject({ status: 'ok' });
  });
});
