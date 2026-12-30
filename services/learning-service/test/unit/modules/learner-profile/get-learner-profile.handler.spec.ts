import { jest } from '@jest/globals';
import { GetLearnerProfileHandler } from '../../../../src/modules/learner-profile/application/queries/get-learner-profile.handler.js';
import { GetLearnerProfileQuery } from '../../../../src/modules/learner-profile/application/queries/get-learner-profile.query.js';
import type { LearnerCard } from '../../../../src/modules/learner-profile/application/ports/learner-card-reader.port.js';
import { ContentClientError } from '../../../../src/shared/application/ports/content-client.port.js';
import { Result } from '../../../../src/shared/kernel/result.js';

const USER = 'c3254eb9-3fb3-4559-9dbf-2cea12f40ed5';
const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const card = (contentId: string, over: Partial<LearnerCard> = {}): LearnerCard => ({
  contentId,
  stability: 30,
  lastReviewedAt: day(1),
  lastRecalledAt: day(1),
  lastRecallMissedAt: null,
  ...over,
});
const down = Result.fail(new ContentClientError('timeout'));

function setup(
  over: {
    rules?: LearnerCard[];
    words?: LearnerCard[];
    catalog?: unknown;
    levels?: unknown;
    sounds?: { cards: unknown[]; flags: unknown[] };
  } = {},
) {
  const content = {
    getGrammarCatalogAtoms: jest.fn(async () => over.catalog ?? Result.ok([])),
    getWordLevels: jest.fn(async () => over.levels ?? Result.ok([])),
  };
  const handler = new GetLearnerProfileHandler(
    { cardsOf: async () => ({ rules: over.rules ?? [], words: over.words ?? [] }) },
    content as never,
    { execute: async () => over.sounds ?? { cards: [], flags: [] } } as never,
  );
  return { content, run: () => handler.execute(new GetLearnerProfileQuery(USER, 'nb')) };
}

const catalog = Result.ok([
  { atomId: 'nb:a', level: 'A2' },
  { atomId: 'nb:b', level: 'A2' },
  { atomId: 'nb:c', level: 'B1' },
]);

describe('GetLearnerProfileHandler (plan 105, У1)', () => {
  it('counts the catalogue, and nothing outside it', async () => {
    const { run } = setup({
      catalog,
      rules: [
        card('nb:a'),
        card('nb:b', { stability: 2, lastReviewedAt: day(5) }),
        card('7b6aae8f-6472-57a2-8f5c-7383faa675b9', { lastReviewedAt: day(20) }),
      ],
    });

    const profile = await run();

    expect(profile.grammar).toEqual({
      levels: [
        { level: 'A2', total: 2, checked: 2, known: 1, learning: 1, notKnown: 0 },
        { level: 'B1', total: 1, checked: 0, known: 0, learning: 0, notKnown: 0 },
      ],
      atoms: [
        { atomId: 'nb:a', level: 'A2', state: 'known' },
        { atomId: 'nb:b', level: 'A2', state: 'learning' },
      ],
    });
    expect(profile.estimate.grammar).toEqual({ level: null, reason: 'too_little_data' });
    expect(profile.sources).toEqual({
      test: null,
      works: { lastAnsweredAt: day(5).toISOString() },
    });
  });

  it('names a level once ten of its rules are checked', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `nb:r${i}`);
    const { run } = setup({
      catalog: Result.ok(ids.map((atomId) => ({ atomId, level: 'B1' }))),
      rules: ids.map((id, i) => card(id, i < 8 ? {} : { stability: 1 })),
    });

    expect((await run()).estimate.grammar).toEqual({ level: 'B1', reason: null });
  });

  it('counts the words of the asked language', async () => {
    const { run, content } = setup({
      words: [card('w1', { lastRecalledAt: null }), card('w2', { stability: 1 }), card('own')],
      levels: Result.ok([
        { itemId: 'w1', language: 'nb', level: 'A2' },
        { itemId: 'w2', language: 'en', level: 'A2' },
      ]),
    });

    const profile = await run();

    expect(content.getWordLevels).toHaveBeenCalledWith(['w1', 'w2', 'own']);
    expect(profile.vocabulary).toEqual({
      levels: [{ level: 'A2', checked: 1, known: 1, learning: 0, notKnown: 0 }],
    });
  });

  it('leaves a section null when content did not answer, and answers the other', async () => {
    const { run } = setup({ catalog: down, words: [card('w1')] });
    const profile = await run();
    expect(profile.grammar).toBeNull();
    expect(profile.estimate.grammar).toEqual({ level: null, reason: 'unavailable' });
    expect(profile.vocabulary).toEqual({ levels: [] });

    const other = await setup({ catalog, levels: down }).run();
    expect(other.vocabulary).toBeNull();
    expect(other.estimate.vocabulary.reason).toBe('unavailable');
    expect(other.grammar?.levels).toHaveLength(2);
  });

  it('says «not built» for a language without a catalogue and for what nobody measures yet', async () => {
    const profile = await setup().run();
    expect(profile.grammar).toBeNull();
    expect(profile.estimate).toMatchObject({
      grammar: { level: null, reason: 'not_built' },
      speech: { level: null, reason: 'not_built' },
      reading: { level: null, reason: 'not_built' },
      listening: { level: null, reason: 'not_built' },
    });
    expect(profile.sources.works).toBeNull();
  });

  it('names a sound weak when a check flagged it or it was missed last time', async () => {
    const sound = (atomId: string, state: string, stability: number, lastReviewedAt: string | null) => ({
      atomId,
      state,
      stability,
      lastReviewedAt,
    });
    const { run } = setup({
      sounds: {
        flags: [{ atomId: 'nb:kj' }],
        cards: [
          sound('nb:kj', 'RELEARNING', 2, day(1).toISOString()),
          sound('nb:y', 'LEARNING', 0.2, day(1).toISOString()),
          sound('nb:u', 'REVIEW', 12, day(1).toISOString()),
          sound('nb:l', 'NEW', 0, null),
        ],
      },
    });

    expect((await run()).sounds.weak).toEqual(['nb:kj', 'nb:y']);
  });
});
