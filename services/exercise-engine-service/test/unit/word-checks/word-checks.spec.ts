import { jest } from '@jest/globals';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CheckWordCommand } from '../../../src/modules/word-checks/application/commands/check-word/check-word.command.js';
import { CheckWordHandler } from '../../../src/modules/word-checks/application/commands/check-word/check-word.handler.js';
import {
  WordCheckSourceError,
  type ReadableWord,
  type WordCheckStanding,
} from '../../../src/modules/word-checks/application/ports/word-check.ports.js';
import { GetWordCheckAccessHandler } from '../../../src/modules/word-checks/application/queries/get-word-check-access/get-word-check-access.handler.js';
import { GetWordCheckAccessQuery } from '../../../src/modules/word-checks/application/queries/get-word-check-access/get-word-check-access.query.js';
import { GetWordReferenceHandler } from '../../../src/modules/word-checks/application/queries/get-word-reference/get-word-reference.handler.js';
import { GetWordReferenceQuery } from '../../../src/modules/word-checks/application/queries/get-word-reference/get-word-reference.query.js';
import { WordCheckPayer } from '../../../src/modules/word-checks/application/word-check-payer.js';
import { spokenEntry } from '../../../src/modules/word-checks/domain/spoken-entry.js';
import { WordCheckRequestDto } from '../../../src/modules/word-checks/presentation/dto/word-check.dto.js';
import { SoundSessionPayer } from '../../../src/modules/sound-sessions/application/session-payer.js';
import {
  AiPrecheckClientError,
  type AiSentenceCheckOutcome,
  type AiSentenceCheckRequest,
} from '../../../src/shared/application/ports/ai-precheck-client.port.js';
import { EntitlementsClientError } from '../../../src/shared/application/ports/entitlements-client.port.js';
import type { MediaAssetDescription } from '../../../src/shared/application/ports/media-assets.port.js';
import { OrganizationClientError } from '../../../src/shared/application/ports/organization-client.port.js';
import { Result } from '../../../src/shared/kernel/result.js';

// Plan 106, К3: a dictionary word said on its card. A mistake here spends somebody else's credits.

const USER = '11111111-1111-4111-8111-111111111111';
const ITEM = '22222222-2222-5222-8222-222222222222';
const TAKE = '33333333-3333-4333-8333-333333333333';
const SCHOOL = '44444444-4444-4444-8444-444444444444';

const OK: AiSentenceCheckOutcome = {
  status: 'ok',
  feedback: { summary: '', items: [], words: [] } as never,
  envelope: { stepMs: 10, levels: [1] },
  aiCallIds: ['c1'],
};

const asset = (over: Partial<MediaAssetDescription> = {}): MediaAssetDescription => ({
  id: TAKE,
  ownerId: USER,
  entityType: 'submission_recording',
  entityId: ITEM,
  status: 'READY',
  mimeType: 'audio/mp4',
  sizeBytes: 20_000,
  durationMs: 1_200,
  ...over,
});

interface Given {
  school?: string | null | 'down';
  settings?: { enabled: boolean; perLearnerMonthlyCredits: number | null } | null | 'down';
  planLimit?: number | null | 'down';
  word?: ReadableWord | null | 'down';
  assets?: MediaAssetDescription[] | 'down';
  outcome?: AiSentenceCheckOutcome | 'down';
  standing?: WordCheckStanding | 'down';
}

function setup(given: Given = {}) {
  const { school = null, settings = { enabled: true, perLearnerMonthlyCredits: 20 }, planLimit = null } = given;
  const { word = { word: 'stilling', language: 'nb' }, assets = [asset()], outcome = OK } = given;
  const organization = {
    resolveLearnerReviewContext: jest.fn(async () =>
      school === 'down'
        ? Result.fail(new OrganizationClientError(503, 'down'))
        : Result.ok({ schoolId: school, groupId: null, groupName: null }),
    ),
  };
  const settingsReader = {
    schoolAiPrecheck: jest.fn(async () => {
      if (settings === 'down') throw new Error('down');
      return settings && { ...settings, perExerciseLimit: 3 };
    }),
  };
  const entitlements = {
    feature: jest.fn(async () =>
      planLimit === 'down'
        ? Result.fail(new EntitlementsClientError(503, 'down'))
        : Result.ok({ enabled: true, limits: planLimit === null ? {} : { perLearnerMonthlyCredits: planLimit } }),
    ),
  };
  const payer = new WordCheckPayer(new SoundSessionPayer(organization as never, settingsReader as never), entitlements as never);
  const words = {
    read: jest.fn(async () => (word === 'down' ? Result.fail(new WordCheckSourceError('content', 503, 'down')) : Result.ok(word))),
  };
  const ai = {
    sentenceCheck: jest.fn(async (_request: AiSentenceCheckRequest) =>
      outcome === 'down' ? Result.fail(new AiPrecheckClientError(503, 'down')) : Result.ok(outcome),
    ),
  };
  const discarder = { discard: jest.fn(async (_assetId: string, _ownerId: string) => true) };
  const media = {
    describe: jest.fn(async () => (assets === 'down' ? Result.fail(new Error('down')) : Result.ok(assets))),
    playback: jest.fn(async () => Result.ok([{ id: 'ref', url: 'http://clip', mimeType: 'audio/wav', expiresAt: 'later', durationMs: 500 }])),
  };
  const references = {
    reference: jest.fn(async (_language: string, _word: string) =>
      Result.ok({ status: 'ok', assetId: 'ref', voice: 'v', durationMs: 500, peaks: [1], sounds: null, tone: 1 }),
    ),
  };
  const door = {
    standing: jest.fn(async (_request: unknown) => {
      const standing = given.standing ?? { status: 'available', languages: ['nb'] };
      return standing === 'down' ? Result.fail(new WordCheckSourceError('ai', 503, 'down')) : Result.ok(standing);
    }),
  };
  const check = new CheckWordHandler(words as never, payer, ai as never, discarder, media as never);
  const reference = new GetWordReferenceHandler(words as never, references as never, media as never);
  const access = new GetWordCheckAccessHandler(payer, door as never);
  return {
    run: (over: { word?: string; explain?: boolean } = {}) =>
      check.execute(new CheckWordCommand(USER, ITEM, over.word ?? null, TAKE, over.explain ?? false, 'ru')),
    refer: (asked: string | null = null) => reference.execute(new GetWordReferenceQuery(USER, ITEM, asked)),
    access: () => access.execute(new GetWordCheckAccessQuery(USER)),
    ai,
    discarder,
    references,
    door,
    entitlements,
    words,
  };
}

/** What ai-service was asked, or undefined when it was not. */
const asked = (s: ReturnType<typeof setup>) => s.ai.sentenceCheck.mock.calls[0]?.[0];

describe('spokenEntry', () => {
  it('is the entry as it is said, or the one word of it asked for', () => {
    expect(spokenEntry('passe på (noen) ...', null)).toEqual({ kind: 'said', text: 'passe på' });
    expect(spokenEntry('Passe på ...', 'Passe')).toEqual({ kind: 'said', text: 'passe' });
  });

  it('refuses a word of the entry nobody says, a stranger, two words at once, and an empty entry', () => {
    expect(spokenEntry('passe på (noen)', 'noen').kind).toBe('not_in_entry');
    expect(spokenEntry('en/ei bok', 'ei').kind).toBe('not_in_entry');
    expect(spokenEntry('stilling', 'hest').kind).toBe('not_in_entry');
    expect(spokenEntry('passe på', 'passe på').kind).toBe('not_in_entry');
    expect(spokenEntry('...', null).kind).toBe('nothing_to_say');
  });
});

describe('CheckWordHandler — what is heard', () => {
  it('has the server’s text heard, unexplained, on its own surface, and gives the outcome back', async () => {
    const s = setup({ word: { word: 'passe på ...', language: 'nb' } });
    const result = await s.run();
    expect(result.value).toEqual({ vocabularyItemId: ITEM, text: 'passe på', ...OK });
    expect(asked(s)).toEqual({
      schoolId: null,
      userId: USER,
      language: 'nb',
      explanationLanguage: 'ru',
      sentence: 'passe på',
      recordingAssetId: TAKE,
      explain: false,
      wordCheck: { perLearnerMonthlyCredits: null },
    });
  });

  it('takes one word of the expression with an explanation, remembered for this learner and entry', async () => {
    const s = setup({ word: { word: 'passe på ...', language: 'nb' } });
    await s.run({ word: 'passe', explain: true });
    await s.run({ word: 'på', explain: true });
    const [first, second] = s.ai.sentenceCheck.mock.calls.map(([r]) => r);
    expect(first).toMatchObject({ sentence: 'passe', explain: true, explainMemoryId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(second!.explainMemoryId).toBe(first!.explainMemoryId);
    // Not the entry's id alone: what one learner had explained must not silence another's.
    expect([USER, ITEM]).not.toContain(first!.explainMemoryId);
  });

  it.each([
    ['a word that is not of the entry', { word: { word: 'passe på', language: 'nb' } }, 'hest', 'WORD_NOT_IN_ENTRY'],
    ['an entry with nothing to say', { word: { word: '...', language: 'nb' } }, undefined, 'NOTHING_TO_SAY'],
    ['somebody else’s personal word, or none', { word: null }, undefined, 'WORD_NOT_FOUND'],
    ['a content-service that is away', { word: 'down' as const }, undefined, 'CONTENT_UNAVAILABLE'],
  ])('refuses %s without a model, and deletes the take', async (_name, given, word, code) => {
    const s = setup(given);
    expect((await s.run({ word })).error).toEqual({ code });
    expect(asked(s)).toBeUndefined();
    expect(s.discarder.discard).toHaveBeenCalledWith(TAKE, USER);
  });
});

describe('CheckWordHandler — who pays', () => {
  it('the school whose learners may check, within the lower of its ceiling and its plan’s', async () => {
    const lowerPlan = setup({ school: SCHOOL, planLimit: 10 });
    await lowerPlan.run();
    expect(asked(lowerPlan)).toMatchObject({ schoolId: SCHOOL, wordCheck: { perLearnerMonthlyCredits: 10 } });
    expect(lowerPlan.entitlements.feature).toHaveBeenCalledWith({ type: 'workspace', id: SCHOOL }, 'ai.practice');
    const lowerSchool = setup({ school: SCHOOL, planLimit: 50 });
    await lowerSchool.run();
    expect(asked(lowerSchool)).toMatchObject({ wordCheck: { perLearnerMonthlyCredits: 20 } });
  });

  it('the learner, when the school has not switched checks on', async () => {
    const s = setup({ school: SCHOOL, settings: { enabled: false, perLearnerMonthlyCredits: 20 } });
    await s.run();
    expect(asked(s)).toMatchObject({ schoolId: null, wordCheck: { perLearnerMonthlyCredits: null } });
  });

  it.each([
    ['the learner’s workspace', { school: 'down' as const }],
    ['the school’s setting', { school: SCHOOL, settings: 'down' as const }],
    ['the school’s plan', { school: SCHOOL, planLimit: 'down' as const }],
  ])('nobody while %s cannot be read — never the learner by default', async (_name, given) => {
    const s = setup(given);
    expect((await s.run()).error).toEqual({ code: 'PAYER_UNKNOWN' });
    expect(asked(s)).toBeUndefined();
    expect(s.discarder.discard).toHaveBeenCalledTimes(1);
  });
});

describe('CheckWordHandler — the take', () => {
  it.each([
    ['somebody else’s', [asset({ ownerId: 'someone-else' })]],
    ['made for another word', [asset({ entityId: 'another-word' })]],
    ['not a recording', [asset({ entityType: 'exercise_asset' })]],
    ['already deleted', [asset({ status: 'DELETED' })]],
    ['unknown', []],
  ])('refuses one that is %s, and touches neither it nor the model', async (_name, assets) => {
    const s = setup({ assets });
    expect((await s.run()).error).toEqual({ code: 'RECORDING_NOT_FOUND' });
    expect(asked(s)).toBeUndefined();
    expect(s.discarder.discard).not.toHaveBeenCalled();
  });

  it('is deleted after an answer, a refusal and a failure alike', async () => {
    const outcomes: Array<Given['outcome']> = [
      OK,
      { status: 'refused', reason: 'learner_limit', retryAfterMs: null, periodEnd: '2027-01-01T00:00:00.000Z' },
      { status: 'refused', reason: 'pool_empty', retryAfterMs: null },
      { status: 'refused', reason: 'language_not_supported', retryAfterMs: null },
      { status: 'refused', reason: 'no_speech', retryAfterMs: null },
      { status: 'failed', errorCode: 'recording_inaudible', aiCallIds: [] },
      'down',
    ];
    for (const outcome of outcomes) {
      const s = setup({ outcome });
      const result = await s.run();
      expect(result.value).toMatchObject(outcome === 'down' ? { status: 'failed', errorCode: 'ai_unavailable' } : outcome!);
      expect(s.discarder.discard).toHaveBeenCalledTimes(1);
    }
  });

  it('is kept while media is still converting it, whoever noticed, so it can be sent again', async () => {
    const uploading = setup({ assets: [asset({ status: 'UPLOADED', durationMs: null })] });
    expect((await uploading.run()).value).toMatchObject({ status: 'failed', errorCode: 'recording_not_ready' });
    expect(asked(uploading)).toBeUndefined();
    expect(uploading.discarder.discard).not.toHaveBeenCalled();
    const converting = setup({ outcome: { status: 'failed', errorCode: 'recording_not_ready', aiCallIds: [] } });
    await converting.run();
    expect(converting.discarder.discard).not.toHaveBeenCalled();
  });

  it('refused on ingest is deleted too, and one that could not be deleted takes no answer away', async () => {
    const failed = setup({ assets: [asset({ status: 'FAILED', durationMs: null })] });
    expect((await failed.run()).error).toEqual({ code: 'RECORDING_FAILED' });
    expect(failed.discarder.discard).toHaveBeenCalledTimes(1);
    const stuck = setup();
    stuck.discarder.discard.mockResolvedValue(false);
    expect((await stuck.run()).value).toMatchObject({ status: 'ok' });
  });

  it('says media is unavailable when it is', async () => {
    expect((await setup({ assets: 'down' }).run()).error).toEqual({ code: 'MEDIA_UNAVAILABLE' });
  });
});

describe('GetWordCheckAccessHandler', () => {
  it('asks ai-service for the payer and its ceiling, and passes the answer on', async () => {
    const s = setup({ school: SCHOOL, planLimit: 10 });
    expect((await s.access()).value).toEqual({ available: true, reason: null, periodEnd: null, languages: ['nb'] });
    expect(s.door.standing).toHaveBeenCalledWith({ userId: USER, schoolId: SCHOOL, perLearnerMonthlyCredits: 10 });
    const spent = setup({ standing: { status: 'refused', reason: 'pool_empty', periodEnd: '2027-01-15T00:00:00.000Z' } });
    expect((await spent.access()).value).toEqual({
      available: false,
      reason: 'pool_empty',
      periodEnd: '2027-01-15T00:00:00.000Z',
      languages: [],
    });
  });

  it('«not known» is an error, not a no', async () => {
    expect((await setup({ school: 'down' }).access()).error).toEqual({ code: 'PAYER_UNKNOWN' });
    expect((await setup({ standing: 'down' }).access()).error).toEqual({ code: 'ACCESS_UNKNOWN' });
    expect((await setup({ standing: { status: 'failed', errorCode: 'gate_unavailable' } }).access()).error).toEqual({ code: 'ACCESS_UNKNOWN' });
  });
});

describe('GetWordReferenceHandler', () => {
  it('links the word alone, of the entry or of an expression', async () => {
    const one = setup({ word: { word: 'Stilling', language: 'nb' } });
    expect((await one.refer()).value).toMatchObject({ status: 'ok', word: 'stilling', clipUrl: 'http://clip' });
    expect(one.references.reference).toHaveBeenCalledWith('nb', 'stilling');
    const many = setup({ word: { word: 'passe på ...', language: 'nb' } });
    await many.refer('passe');
    expect(many.references.reference).toHaveBeenCalledWith('nb', 'passe');
  });

  it('has none for a whole expression or a number, and synthesizes nothing', async () => {
    for (const word of ['passe på', '1990']) {
      const s = setup({ word: { word, language: 'nb' } });
      expect((await s.refer()).value).toMatchObject({ status: 'none', reason: 'not_a_word' });
      expect(s.references.reference).not.toHaveBeenCalled();
    }
  });

  it('refuses a word the learner may not read, and one that is not of the entry', async () => {
    const hidden = setup({ word: null });
    expect((await hidden.refer()).error).toEqual({ code: 'WORD_NOT_FOUND' });
    const stranger = setup();
    expect((await stranger.refer('hest')).error).toEqual({ code: 'WORD_NOT_IN_ENTRY' });
    expect(stranger.references.reference).not.toHaveBeenCalled();
  });
});

describe('WordCheckRequestDto', () => {
  it('takes seeded ids (uuid v5) and does not require the optional fields', async () => {
    const dto = plainToInstance(WordCheckRequestDto, { vocabularyItemId: ITEM, recordingAssetId: TAKE });
    expect(await validate(dto)).toEqual([]);
  });
});
