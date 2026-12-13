import { RequestUploadCommand } from '../../../src/modules/assets/application/commands/request-upload/request-upload.command.js';
import { StoreSynthesizedAudioCommand } from '../../../src/modules/assets/application/commands/store-synthesized-audio/store-synthesized-audio.command.js';
import { WordReferenceService, trimmed } from '../../../src/modules/pronunciation/word-reference.service.js';
import { toRow, type WordReferenceRow } from '../../../src/modules/pronunciation/word-reference.store.js';
import { buildWav, parseWav, pcmDurationMs, silence } from '../../../src/infrastructure/audio/wav.js';
import { isContentEntityType } from '../../../src/shared/application/ports/storage.port.js';
import { isPlatformClip } from '../../../src/modules/assets/domain/policies/reference-clip-policy.js';
import { SWEPT_CONTENT_TYPES } from '../../../src/modules/assets/application/services/sweep-orphan-content-assets.service.js';
import type { WordAloneSynthesis } from '../../../src/shared/application/ports/reference-synthesizer.port.js';
import { Result } from '../../../src/shared/kernel/result.js';

const AZURE = { sampleRate: 16_000, channels: 1, bitsPerSample: 16 };
/** A word as Azure gives it alone: 200 ms of nothing, 300 ms of sound, 1.3 s of padding. */
const SOUND = Buffer.alloc(16 * 300 * 2, 0x40);
const WAV = buildWav({ ...AZURE, data: Buffer.concat([silence(200, AZURE), SOUND, silence(1300, AZURE)]) });
/** Its sounds on the untrimmed clip, as ai-service times them. */
const SOUNDS = [
  { symbol: 't', startMs: 200, durationMs: 60 },
  { symbol: 'ɑ', startMs: 260, durationMs: 120 },
  { symbol: 'k', startMs: 380, durationMs: 120 },
];
const FINN = 'nb-NO-FinnNeural';
const PERNILLE = 'nb-NO-PernilleNeural';
const ISELIN = 'nb-NO-IselinNeural';

const okWord = (): WordAloneSynthesis => ({
  status: 'ok',
  clip: { wav: WAV, audioMs: 1800, voice: FINN, accuracy: 97, sounds: SOUNDS, tone: null, measure: null },
});

/** The table, with the real store's rule: a kept clip is never replaced. */
function fakeStore() {
  const rows = new Map<string, WordReferenceRow>();
  const keyOf = (r: { language: string; word: string; voice: string }) => `${r.language}:${r.word}:${r.voice}`;
  return {
    rows,
    find: jest.fn(async (key: { language: string; word: string; voice: string }) => rows.get(keyOf(key)) ?? null),
    save: jest.fn(async (row: WordReferenceRow) => {
      const existing = rows.get(keyOf(row));
      if (existing?.status === 'ok') return { row: existing, written: false };
      rows.set(keyOf(row), row);
      return { row, written: true };
    }),
  };
}

function setup(
  word: (...args: unknown[]) => Promise<WordAloneSynthesis> = async () => okWord(),
  voices: string[] = [FINN],
) {
  const store = fakeStore();
  const synthesizer = { provider: 'ai-service', reference: jest.fn(), wordAlone: jest.fn(word) };
  let n = 0;
  const commandBus = {
    execute: jest.fn(async (command: unknown) => {
      if (command instanceof RequestUploadCommand) {
        n += 1;
        return Result.ok({ assetId: `asset-${n}`, storageKey: `k/${n}`, uploadUrl: 'u', expiresAt: new Date() });
      }
      return Result.ok();
    }),
  };
  const assets = { findById: jest.fn(async (id: string) => ({ id })) };
  const purger = { purge: jest.fn(async () => Result.ok()) };
  const config = { get: jest.fn(() => ({ nb: voices })) };
  const service = new WordReferenceService(
    synthesizer as never,
    assets as never,
    store as never,
    purger as never,
    commandBus as never,
    config as never,
  );
  return { service, store, synthesizer, commandBus, assets, purger };
}

describe('WordReferenceService (plan 95, step 2)', () => {
  it('asks Finn once with the toneme check and keeps a trimmed WAV of the platform', async () => {
    const { service, synthesizer, commandBus, store } = setup();
    const result = await service.getOrCreate('Takk ', 'nb');

    expect(synthesizer.wordAlone).toHaveBeenCalledWith('takk', 'nb', FINN, { checkTone: true });
    const request = commandBus.execute.mock.calls[0]![0] as RequestUploadCommand;
    expect(request).toMatchObject({
      ownerId: '00000000-0000-0000-0000-000000000000',
      mimeType: 'audio/wav',
      entityType: 'word_reference_clip',
      entityId: `nb:takk:${FINN}`,
      origin: 'SYNTHESIZED',
    });
    const stored = commandBus.execute.mock.calls[1]![0] as StoreSynthesizedAudioCommand;
    // 100 ms lead + 300 ms of sound + 150 ms tail.
    expect(pcmDurationMs(parseWav(stored.audio))).toBe(550);

    expect(result.value).toMatchObject({
      status: 'ok',
      word: 'takk',
      voice: FINN,
      assetId: 'asset-1',
      durationMs: 550,
      accuracy: 97,
      cached: false,
    });
    if (result.value?.status !== 'ok') throw new Error('not ok');
    // The sounds move by the 100 ms cut from the front.
    expect(result.value.sounds).toEqual([
      { symbol: 't', startMs: 100, durationMs: 60 },
      { symbol: 'ɑ', startMs: 160, durationMs: 120 },
      { symbol: 'k', startMs: 280, durationMs: 120 },
    ]);
    expect(result.value.peaks).toHaveLength(100);
    expect(Math.max(...result.value.peaks)).toBe(1);
    expect(store.rows.size).toBe(1);
  });

  it('serves the next learner from the table without a synthesis', async () => {
    const { service, synthesizer } = setup();
    await service.getOrCreate('takk', 'nb');
    const again = await service.getOrCreate('TAKK', 'nb');
    expect(again.value).toMatchObject({ status: 'ok', assetId: 'asset-1', cached: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(1);
  });

  it('makes a word asked twice at once only once', async () => {
    const { service, synthesizer } = setup();
    const [a, b] = await Promise.all([service.getOrCreate('takk', 'nb'), service.getOrCreate('takk', 'nb')]);
    expect(a.value).toEqual(b.value);
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(1);
  });

  it('keeps a toneme the voice got wrong, and asks again only with retry', async () => {
    const { service, synthesizer } = setup(async () => ({
      status: 'rejected',
      reason: 'tone_mismatch',
      voice: FINN,
      accuracy: 91,
      tone: 2,
      measure: { onset: -0.3, post: -2.4, score: 0.9, tone: 1 },
    }));
    expect((await service.getOrCreate('bønner', 'nb')).value).toEqual({
      status: 'rejected',
      language: 'nb',
      word: 'bønner',
      voice: FINN,
      reason: 'tone_mismatch',
      tone: 2,
      cached: false,
    });
    expect((await service.getOrCreate('bønner', 'nb')).value).toMatchObject({ status: 'rejected', cached: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(1);
    await service.getOrCreate('bønner', 'nb', { retry: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(2);
  });

  it('turns a kept rejection into a clip when the retry passes', async () => {
    let calls = 0;
    const { service } = setup(async () =>
      calls++ === 0
        ? { status: 'rejected', reason: 'tone_unsure', voice: FINN, accuracy: 90, tone: 2, measure: null }
        : okWord(),
    );
    await service.getOrCreate('bønner', 'nb');
    expect((await service.getOrCreate('bønner', 'nb', { retry: true })).value).toMatchObject({ status: 'ok' });
    expect((await service.getOrCreate('bønner', 'nb')).value).toMatchObject({ status: 'ok', cached: true });
  });

  it('never re-makes a kept clip, retry or not', async () => {
    const { service, synthesizer } = setup();
    await service.getOrCreate('takk', 'nb');
    await service.getOrCreate('takk', 'nb', { retry: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(1);
  });

  it("keeps ai-service's refusal of a word, but not a switched-off synthesis or a failure", async () => {
    const ambiguous = setup(async () => ({ status: 'refused', reason: 'tone_ambiguous' }));
    expect((await ambiguous.service.getOrCreate('kommer', 'nb')).value).toMatchObject({
      status: 'refused',
      reason: 'tone_ambiguous',
    });
    expect(ambiguous.store.rows.size).toBe(1);

    const off = setup(async () => ({ status: 'refused', reason: 'not_available' }));
    expect((await off.service.getOrCreate('takk', 'nb')).error).toBe('NOT_AVAILABLE');
    expect(off.store.rows.size).toBe(0);

    const down = setup(async () => {
      throw new Error('ai-service responded 502');
    });
    expect((await down.service.getOrCreate('takk', 'nb')).error).toBe('SYNTHESIS_FAILED');
    expect(down.store.rows.size).toBe(0);
  });

  it('refuses, without asking or keeping, what is not one word and a language without a voice', async () => {
    const { service, synthesizer, store } = setup();
    expect((await service.getOrCreate('takk skal du ha', 'nb')).value).toMatchObject({
      status: 'refused',
      reason: 'not_a_word',
    });
    expect((await service.getOrCreate('tack', 'sv')).value).toMatchObject({
      status: 'refused',
      reason: 'language_not_supported',
      voice: null,
    });
    expect(synthesizer.wordAlone).not.toHaveBeenCalled();
    expect(store.rows.size).toBe(0);
  });

  it('drops its own asset when another node kept the word first', async () => {
    const { service, store, purger } = setup();
    store.rows.set(`nb:takk:${FINN}`, {
      status: 'ok',
      language: 'nb',
      word: 'takk',
      voice: FINN,
      assetId: 'winner',
      accuracy: 95,
      tone: null,
      measure: null,
      sounds: null,
      durationMs: 500,
      peaks: [],
    });
    // The other node wrote between this node's read and its write.
    store.find.mockResolvedValueOnce(null);
    const result = await service.getOrCreate('takk', 'nb');
    expect(result.value).toMatchObject({ status: 'ok', assetId: 'winner', cached: true });
    expect(purger.purge).toHaveBeenCalledWith({ id: 'asset-1' });
  });
});

describe('WordReferenceService voices in order (plan 91, 1.8-145)', () => {
  const rejected = (voice: string): WordAloneSynthesis => ({
    status: 'rejected',
    reason: 'tone_mismatch',
    voice,
    accuracy: 90,
    tone: 2,
    measure: null,
  });
  const keptBy = (voice: string): WordAloneSynthesis => {
    const word = okWord();
    if (word.status !== 'ok') throw new Error('not ok');
    return { status: 'ok', clip: { ...word.clip, voice } };
  };
  const CHAIN = [FINN, PERNILLE, ISELIN];

  it('hands a word whose toneme Finn got wrong to Pernille, and keeps both rows', async () => {
    const { service, synthesizer, store } = setup(
      async (_w, _l, voice) => (voice === FINN ? rejected(FINN) : keptBy(voice as string)),
      CHAIN,
    );
    expect((await service.getOrCreate('bønner', 'nb')).value).toMatchObject({ status: 'ok', voice: PERNILLE, cached: false });
    expect(synthesizer.wordAlone.mock.calls.map((c) => c[2])).toEqual([FINN, PERNILLE]);
    expect([...store.rows.keys()]).toEqual([`nb:bønner:${FINN}`, `nb:bønner:${PERNILLE}`]);
    // The next learner: Pernille's clip, nothing synthesized.
    expect((await service.getOrCreate('bønner', 'nb')).value).toMatchObject({ status: 'ok', voice: PERNILLE, cached: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(2);
  });

  it('answers with a clip any voice keeps without trying the ones before it again', async () => {
    const { service, synthesizer, store } = setup(async () => okWord(), CHAIN);
    store.rows.set(`nb:lese:${FINN}`, { status: 'rejected', language: 'nb', word: 'lese', voice: FINN, reason: 'tone_unsure', accuracy: 90, tone: 2, measure: null });
    store.rows.set(`nb:lese:${ISELIN}`, { status: 'ok', language: 'nb', word: 'lese', voice: ISELIN, assetId: 'iselin', accuracy: 95, tone: 2, measure: null, sounds: null, durationMs: 400, peaks: [] });
    expect((await service.getOrCreate('lese', 'nb')).value).toMatchObject({ status: 'ok', assetId: 'iselin', cached: true });
    expect(synthesizer.wordAlone).not.toHaveBeenCalled();
  });

  it('gives Finn’s rejection when every voice is rejected, and asks none again without retry', async () => {
    const { service, synthesizer } = setup(async (_w, _l, voice) => rejected(voice as string), CHAIN);
    expect((await service.getOrCreate('vinne', 'nb')).value).toMatchObject({ status: 'rejected', voice: FINN, cached: false });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(3);
    expect((await service.getOrCreate('vinne', 'nb')).value).toMatchObject({ status: 'rejected', voice: FINN, cached: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(3);
    await service.getOrCreate('vinne', 'nb', { retry: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(6);
  });

  it('stops at a refusal of the word: no other voice could say it either', async () => {
    const { service, synthesizer } = setup(async () => ({ status: 'refused', reason: 'tone_ambiguous' }), CHAIN);
    expect((await service.getOrCreate('kommer', 'nb')).value).toMatchObject({ status: 'refused', reason: 'tone_ambiguous' });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(1);
    expect((await service.getOrCreate('kommer', 'nb')).value).toMatchObject({ status: 'refused', cached: true });
    expect(synthesizer.wordAlone).toHaveBeenCalledTimes(1);
  });

  it('tries the voice left untried after a failure on the next ask', async () => {
    let down = true;
    const { service, synthesizer } = setup(async (_w, _l, voice) => {
      if (voice === FINN) return rejected(FINN);
      if (down) throw new Error('ai-service responded 502');
      return keptBy(voice as string);
    }, CHAIN);
    expect((await service.getOrCreate('bønner', 'nb')).error).toBe('SYNTHESIS_FAILED');
    down = false;
    expect((await service.getOrCreate('bønner', 'nb')).value).toMatchObject({ status: 'ok', voice: PERNILLE });
    // Finn's kept rejection is not asked again.
    expect(synthesizer.wordAlone.mock.calls.map((c) => c[2])).toEqual([FINN, PERNILLE, PERNILLE]);
  });
});

describe('word reference clips', () => {
  it('trims a clip without sounds, and keeps sounds inside the stored clip', () => {
    expect(trimmed({ wav: WAV, sounds: null }).sounds).toBeNull();
    const late = trimmed({ wav: WAV, sounds: [{ symbol: 'k', startMs: 1700, durationMs: 100 }] });
    expect(late.sounds).toEqual([{ symbol: 'k', startMs: 550, durationMs: 0 }]);
  });

  it('is read like lesson media, uploaded by nobody and swept by no orphan sweep', () => {
    expect(isContentEntityType('word_reference_clip')).toBe(true);
    expect(isPlatformClip('word_reference_clip')).toBe(true);
    expect(SWEPT_CONTENT_TYPES).not.toContain('word_reference_clip');
  });

  it('refuses a stored ok row without its clip, and an unknown status', () => {
    const base = {
      language: 'nb',
      word: 'takk',
      voice: FINN,
      reason: null,
      accuracy: 97,
      tone: null,
      measure: null,
      sounds: null,
      durationMs: null,
      peaks: null,
    };
    expect(() => toRow({ ...base, status: 'ok', assetId: null })).toThrow('without its clip');
    expect(() => toRow({ ...base, status: 'maybe', assetId: null })).toThrow('unknown value');
    expect(toRow({ ...base, status: 'refused', reason: 'not_in_lexicon', assetId: null })).toMatchObject({
      status: 'refused',
      reason: 'not_in_lexicon',
    });
  });
});
