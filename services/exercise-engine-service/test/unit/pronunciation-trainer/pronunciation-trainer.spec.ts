import { jest } from '@jest/globals';
import { SAMPLE_PROMPT_IDS, sampleDocument, toContent, toExpectedAnswers } from '@ssz/shared-kernel/read-aloud';
import { wordsOf } from '@ssz/shared-kernel/text';
import { TrainerAccess } from '../../../src/modules/pronunciation-trainer/application/trainer-access.js';
import { GetTrainerWordsHandler } from '../../../src/modules/pronunciation-trainer/application/queries/get-trainer-words/get-trainer-words.handler.js';
import { GetTrainerWordsQuery } from '../../../src/modules/pronunciation-trainer/application/queries/get-trainer-words/get-trainer-words.query.js';
import { GetTrainerReferenceHandler } from '../../../src/modules/pronunciation-trainer/application/queries/get-trainer-reference/get-trainer-reference.handler.js';
import { GetTrainerReferenceQuery } from '../../../src/modules/pronunciation-trainer/application/queries/get-trainer-reference/get-trainer-reference.query.js';
import {
  isNumberToken,
  isPassageWord,
  trainerWords,
  weakWordsOf,
} from '../../../src/modules/pronunciation-trainer/domain/trainer-words.js';
import { readWordReference } from '../../../src/infrastructure/http/http-pronunciation-trainer.clients.js';
import {
  TrainerNeighbourError,
  type WordReferenceAnswer,
} from '../../../src/shared/application/ports/pronunciation-trainer.port.js';
import { Result } from '../../../src/shared/kernel/result.js';

// Plan 95, step 4: the trainer's words (Q1, Q2) and the reference of one.

describe('trainer words (domain)', () => {
  const passage = {
    itemId: 'p1',
    text: 'Takk for maten, og takk for kaffen!',
    words: [
      { text: 'takk', functionWord: false },
      { text: 'for', functionWord: true },
      { text: 'maten', functionWord: false },
      { text: 'og', functionWord: true },
      { text: 'takk', functionWord: false },
      { text: 'for', functionWord: true },
      { text: 'kaffen', functionWord: false },
    ],
  };

  it('offers each content word once, in order, with its places (Q2: no function words)', () => {
    expect(trainerWords([passage], new Map())).toEqual([
      { itemId: 'p1', word: 'takk', positions: [0, 4], weak: false },
      { itemId: 'p1', word: 'maten', positions: [2], weak: false },
      { itemId: 'p1', word: 'kaffen', positions: [6], weak: false },
    ]);
  });

  it('puts the weak words first, a weak function word included (Q1)', () => {
    const words = trainerWords([passage], new Map([['p1', new Set(['kaffen', 'og'])]]));
    expect(words.map((w) => [w.word, w.weak])).toEqual([
      ['og', true],
      ['kaffen', true],
      ['takk', false],
      ['maten', false],
    ]);
  });

  it('leaves out a word the engine would not find in the passage', () => {
    const odd = { ...passage, words: [...passage.words, { text: 'kaffe-kopp', functionWord: false }] };
    expect(trainerWords([odd], new Map()).map((w) => w.word)).not.toContain('kaffe-kopp');
  });

  it('leaves numbers out — «10 000» is neither «10» nor «000» to say (plan 91, 1.8-105)', () => {
    const prices = {
      itemId: 'p2',
      text: 'Det koster 10 000 kroner i 2026.',
      words: [
        { text: 'det', functionWord: true },
        { text: 'koster', functionWord: false },
        { text: '10', functionWord: false },
        { text: '000', functionWord: false },
        { text: 'kroner', functionWord: false },
        { text: 'i', functionWord: true },
        { text: '2026', functionWord: false },
      ],
    };
    // Even a number the last review heard badly stays out; the places of the words keep counting it.
    expect(trainerWords([prices], new Map([['p2', new Set(['000'])]]))).toEqual([
      { itemId: 'p2', word: 'koster', positions: [1], weak: false },
      { itemId: 'p2', word: 'kroner', positions: [4], weak: false },
    ]);
    expect(isPassageWord('000', prices.text)).toBe(false);
    expect(isNumberToken('12.5')).toBe(true);
    expect(isNumberToken('b1-nivå')).toBe(false);
  });

  it('calls weak what the result screen calls unclear and what a sound remark points at', () => {
    const words = [
      { text: 'Takk', accuracy: 92, error: 'none' as const },
      { text: 'for', accuracy: 41, error: 'none' as const },
      { text: 'maten', accuracy: 70, error: 'mispronunciation' as const },
      { text: 'og', accuracy: 0, error: 'omission' as const },
      { text: 'kaffen', accuracy: 80, error: 'none' as const },
    ];
    expect([...weakWordsOf(words, [4, 3])].sort()).toEqual(['for', 'kaffen', 'maten']);
  });

  it('takes one word of the passage only', () => {
    expect(isPassageWord('Maten', 'Takk for maten!')).toBe(true);
    expect(isPassageWord('takk for', 'Takk for maten!')).toBe(false);
    expect(isPassageWord('kaffen', 'Takk for maten!')).toBe(false);
  });
});

const [P1] = SAMPLE_PROMPT_IDS;
const doc = sampleDocument();
const document = { content: toContent(doc), expectedAnswers: toExpectedAnswers(doc) };
const firstPassage = doc.prompts[0]!.text;
const FUNCTION = new Set(['og', 'i', 'på', 'er', 'jeg', 'det', 'en', 'til', 'av', 'som', 'har', 'med', 'for']);

function attemptOf(over: Record<string, unknown> = {}) {
  return {
    id: 'att-2',
    userId: 'user-1',
    exerciseId: 'ex-1',
    templateCode: 'read_aloud',
    targetLanguage: 'nb',
    status: 'IN_PROGRESS',
    reviewedBy: null,
    reviewedAt: null,
    pendingAiVerdict: () => null,
    ...over,
  };
}

function access(attempt = attemptOf()) {
  return new TrainerAccess(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { findById: jest.fn(async (id: string) => (id === attempt.id ? attempt : null)) } as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { getExerciseForAttempt: jest.fn(async () => Result.ok({ exercise: document })) } as any,
  );
}

const passageWords = (fails = false) => ({
  of: jest.fn(async (_l: string, text: string) =>
    fails
      ? Result.fail(new TrainerNeighbourError(503, 'down'))
      : Result.ok(wordsOf(text).map((w) => ({ text: w, functionWord: FUNCTION.has(w) }))),
  ),
});

describe('GetTrainerWordsHandler', () => {
  const weakWord = wordsOf(firstPassage).find((w) => !FUNCTION.has(w) && wordsOf(firstPassage).indexOf(w) > 0)!;

  function setup(opts: { tries?: unknown[]; review?: unknown; wordsFail?: boolean } = {}) {
    const current = attemptOf();
    const drafts = { findByAttempt: jest.fn(async () => opts.review ?? null) };
    const handler = new GetTrainerWordsHandler(
      access(current),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { findAllByUser: jest.fn(async () => ({ items: opts.tries ?? [current], total: 1 })) } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      drafts as any,
      passageWords(opts.wordsFail),
    );
    return { run: (userId = 'user-1') => handler.execute(new GetTrainerWordsQuery('att-2', userId)), drafts };
  }

  it('lists the passage words without function words, nothing weak before a review', async () => {
    const result = await setup().run();
    expect(result.isOk).toBe(true);
    const { words, weakFrom, language } = result.value!;
    expect(language).toBe('nb');
    expect(weakFrom).toBeNull();
    expect(words.length).toBeGreaterThan(0);
    expect(words.every((w) => !FUNCTION.has(w.word) && !w.weak)).toBe(true);
  });

  it('puts first what the last machine review of the exercise found weak', async () => {
    const reviewed = attemptOf({ id: 'att-1', status: 'RETURNED', reviewedBy: 'ai', reviewedAt: new Date('2026-11-28') });
    const review = {
      status: 'READY',
      items: [],
      reading: {
        prompts: [{ itemId: P1, pronunciation: { words: [{ text: weakWord, accuracy: 30, error: 'none' }] } }],
      },
    };
    const { run, drafts } = setup({ tries: [attemptOf(), reviewed], review });
    const { words, weakFrom } = (await run()).value!;
    expect(drafts.findByAttempt).toHaveBeenCalledWith('att-1', 'voice_review');
    expect(weakFrom).toEqual({ attemptId: 'att-1', reviewedAt: new Date('2026-11-28') });
    expect(words[0]).toMatchObject({ itemId: P1, word: weakWord, weak: true });
  });

  it('refuses another learner and answers 503 when the passage words cannot be read', async () => {
    expect((await setup().run('user-9')).error).toEqual({ code: 'FORBIDDEN' });
    expect((await setup({ wordsFail: true }).run()).error).toEqual({ code: 'PASSAGE_WORDS_UNAVAILABLE' });
  });
});

describe('GetTrainerReferenceHandler', () => {
  const word = wordsOf(firstPassage).find((w) => !FUNCTION.has(w))!;
  const OK: WordReferenceAnswer = {
    status: 'ok',
    assetId: 'ref-1',
    voice: 'nb-NO-FinnNeural',
    durationMs: 520,
    peaks: [0.1, 1],
    sounds: [{ symbol: 'k', startMs: 100, durationMs: 60 }],
    tone: null,
  };

  function setup(answer: WordReferenceAnswer | null = OK) {
    const references = {
      reference: jest.fn(async () => (answer ? Result.ok(answer) : Result.fail(new TrainerNeighbourError(503, 'down')))),
    };
    const media = {
      describe: jest.fn(),
      playback: jest.fn(async (ids: string[]) =>
        Result.ok(ids.map((id) => ({ id, url: `https://minio/${id}`, mimeType: 'audio/wav', expiresAt: 'soon', durationMs: 520 }))),
      ),
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const handler = new GetTrainerReferenceHandler(access(), references, media as any);
    const run = (w = word, itemId = P1!) => handler.execute(new GetTrainerReferenceQuery('att-2', 'user-1', itemId, w));
    return { run, references, media };
  }

  it('answers the cached reference with a link signed now', async () => {
    const { run, references } = setup();
    const result = await run(word.toUpperCase());
    expect(references.reference).toHaveBeenCalledWith('nb', word);
    expect(result.value).toEqual({
      status: 'ok',
      word,
      voice: 'nb-NO-FinnNeural',
      clipUrl: 'https://minio/ref-1',
      expiresAt: 'soon',
      durationMs: 520,
      peaks: [0.1, 1],
      sounds: [{ symbol: 'k', startMs: 100, durationMs: 60 }],
      tone: null,
    });
  });

  it('says why there is none (Q4: the voice got the toneme wrong)', async () => {
    const { run } = setup({ status: 'rejected', reason: 'tone_mismatch', tone: 2 });
    expect((await run()).value).toEqual({ status: 'none', word, reason: 'tone_mismatch', tone: 2 });
  });

  it('asks for nothing outside the passage, and is unavailable when media is', async () => {
    const outside = setup();
    expect((await outside.run('sjiraff')).error).toEqual({ code: 'WORD_NOT_IN_PASSAGE' });
    expect((await outside.run(word, 'no-such-prompt')).error).toEqual({ code: 'WORD_NOT_IN_PASSAGE' });
    expect(outside.references.reference).not.toHaveBeenCalled();
    expect((await setup(null).run()).error).toEqual({ code: 'REFERENCE_UNAVAILABLE' });
  });
});

describe("media's word reference answer", () => {
  it('reads ok, none and junk', () => {
    expect(
      readWordReference({ status: 'ok', assetId: 'a', voice: 'v', durationMs: 500, peaks: [1], sounds: null, tone: 2 }),
    ).toEqual({ status: 'ok', assetId: 'a', voice: 'v', durationMs: 500, peaks: [1], sounds: null, tone: 2 });
    expect(readWordReference({ status: 'refused', reason: 'tone_ambiguous', tone: null })).toEqual({
      status: 'refused',
      reason: 'tone_ambiguous',
      tone: null,
    });
    expect(readWordReference({ status: 'ok', voice: 'v' })).toBeNull();
    expect(readWordReference(null)).toBeNull();
  });
});
