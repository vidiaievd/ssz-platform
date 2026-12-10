import type { AiGateway } from '../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../ledger/domain/ai-call.js';
import type { IPitchTracker, PitchSpan } from '../../pronunciation/application/ports/pitch-tracker.js';
import type { IPronunciationLexiconReader } from '../../pronunciation/application/ports/pronunciation-lexicon.reader.js';
import type { LexiconVariant } from '../../pronunciation/domain/align-word.js';
import type { PronouncedWord } from '../../providers/domain/speech-result.js';
import { Result } from '../../../shared/kernel/result.js';
import { MakeWordClipCommand } from './application/make-word-clip/make-word-clip.command.js';
import { MakeWordClipHandler } from './application/make-word-clip/make-word-clip.handler.js';
import { toWordClipResponse } from './presentation/reference-clip.dto.js';

const VOICES = ['nb-NO-PernilleNeural', 'nb-NO-FinnNeural', 'nb-NO-IselinNeural'];
const LEXICON: Record<string, LexiconVariant[]> = {
  bønner: [{ nofabet: 'B OEH2 N AX0 R' }],
  bønder: [{ nofabet: 'B OEH1 N AX0 R' }],
  hus: [{ nofabet: 'H UU1 S' }],
  // A surname spelt like the word, with another first sound, and the abbreviation BI (plan 91, 1.8-146 / 1.8-150).
  kinn: [
    { nofabet: 'K IH1 N', pos: 'PM|person|SUR', wordform: 'Kinn' },
    { nofabet: 'KJ IH1 N', pos: 'NN', wordform: 'kinn' },
  ],
  bi: [
    { nofabet: 'B EE2 II3', pos: 'PM|group|ORG', wordform: 'BI' },
    { nofabet: 'B II1', pos: 'VB', wordform: 'bi' },
  ],
  tømmer: [
    { nofabet: 'T OEH1 M AX0 R', pos: 'NN' },
    { nofabet: 'T OEH2 M AX0 R', pos: 'VB' },
  ],
};

// A word alone: it starts 100 ms into the clip, the stressed vowel at 150.
const FIVE = [
  [100, 40],
  [150, 70],
  [230, 60],
  [300, 40],
  [350, 40],
].map(([startMs, durationMs]) => ({ startMs: startMs!, durationMs: durationMs!, accuracy: 95 }));
const THREE = FIVE.slice(0, 3);
// F0 from the stressed vowel on (the calibration curves of the reference spec): toneme 2 and toneme 1.
const TONE_2 = [
  2, 1.7, 1.5, 1.2, 0.8, 0.3, 0.1, 0.1, -0.3, -0.8, -1.4, -1.8, -2.1, -2.3, -2.5, -2.3, -2.2, -2.3, -2.3, -2.3, -2.3,
  -2.4,
];
const TONE_1 = [
  -0.3, -0.7, -1.1, -1.5, -1.8, -2.2, -2.5, -2.5, -2.7, -2.9, -2.9, -3, -3.1, -3.1, -3.1, -3.2, -2.9, -2.4, -2.2, -2,
  -1.7, -1.4,
];

interface Setup {
  voices?: string[];
  words?: (word: string) => PronouncedWord[];
  synthesis?: unknown;
  speech?: unknown;
  curve?: Array<number | null>;
  pitchFails?: boolean;
  lexiconFails?: boolean;
}

function setup(options: Setup = {}) {
  const contexts: CallContext[] = [];
  const texts: string[] = [];
  const spans: PitchSpan[][] = [];
  const gateway = {
    voicesOf: jest.fn(async () => options.voices ?? VOICES),
    callSynthesis: jest.fn(async (_c: string, context: CallContext, request: { text: string; voice: string }) => {
      contexts.push(context);
      texts.push(request.text);
      const routed =
        (options.synthesis as never) ??
        Result.ok({
          result: { audio: { format: 'wav', data: new Uint8Array([7, 8]) }, audioMs: 640, voice: request.voice, characters: 5 },
        });
      return { routed, recorded: { callId: 'tts-1', cost: null, credits: '0.0001' }, latencyMs: 5 };
    }),
    callSpeech: jest.fn(async (_c: string, context: CallContext, request: { referenceText: string }) => {
      contexts.push(context);
      texts.push(request.referenceText);
      const words = options.words?.(request.referenceText) ?? [
        { text: request.referenceText, accuracy: 98, error: 'none', phonemes: [] },
      ];
      const routed =
        (options.speech as never) ??
        Result.ok({
          result: { transcript: '', words: [], pronunciation: { accuracy: 98, fluency: 98, completeness: 100, prosody: null, words } },
        });
      return { routed, recorded: { callId: 'check-1', cost: null, credits: '0.0002' }, latencyMs: 5 };
    }),
  };
  const lexicon: IPronunciationLexiconReader = {
    variantsOf: jest.fn(async (_l: string, words: readonly string[]) => {
      if (options.lexiconFails) throw new Error('db down');
      return new Map(words.filter((w) => LEXICON[w]).map((w) => [w, LEXICON[w]!]));
    }),
  };
  const pitch: IPitchTracker = {
    track: jest.fn(async (_wav: Buffer, asked: readonly PitchSpan[]) => {
      if (options.pitchFails) throw new Error('Pitch tracker answered 404');
      spans.push([...asked]);
      return { durationMs: 640, referenceHz: 120, stepMs: 10, curves: [{ ...asked[0]!, points: options.curve ?? TONE_2 }] };
    }),
  };
  const handler = new MakeWordClipHandler(gateway as unknown as AiGateway, lexicon, pitch);
  const make = (word: string, voice = 'nb-NO-FinnNeural', language = 'nb', checkTone?: boolean) =>
    handler.execute(new MakeWordClipCommand({ language, word, voice, checkTone }));
  const trainer = (word: string) => make(word, 'nb-NO-FinnNeural', 'nb', true);
  return { make, trainer, gateway, lexicon, pitch, contexts, texts, spans };
}

const heardWith =
  (phonemes: typeof FIVE, accuracy = 96) =>
  (word: string): PronouncedWord[] => [{ text: word, accuracy, error: 'none', phonemes }];

describe('word clips (plan 86, step 4z.2)', () => {
  it('speaks the word alone with the voice asked for, hears it back, the platform paying', async () => {
    const { make, gateway, contexts, texts } = setup();
    const outcome = await make('Kjære');
    expect(outcome).toEqual({
      status: 'ok',
      clip: {
        audio: new Uint8Array([7, 8]),
        audioMs: 640,
        voice: 'nb-NO-FinnNeural',
        accuracy: 98,
        sounds: null,
        tone: null,
        measure: null,
      },
      aiCallIds: ['tts-1', 'check-1'],
    });
    expect(texts).toEqual(['kjære', 'kjære']);
    expect(gateway.callSynthesis.mock.calls[0]![2]).toMatchObject({ voice: 'nb-NO-FinnNeural', language: 'nb' });
    expect(contexts.every((c) => c.payer.type === 'platform' && c.surface === 'authoring')).toBe(true);
  });

  it('answers the audio as base64', async () => {
    const { make } = setup();
    const body = toWordClipResponse(await make('kjære'));
    expect(body.clip?.wav).toBe(Buffer.from([7, 8]).toString('base64'));
  });

  it('refuses more than one word, and a voice the model does not have, before any call', async () => {
    const { make, gateway } = setup();
    expect(await make('kjære venn')).toEqual({ status: 'refused', reason: 'not_a_word' });
    expect(await make('kjære', 'nb-NO-Ola')).toEqual({ status: 'refused', reason: 'not_available' });
    expect(gateway.callSynthesis).not.toHaveBeenCalled();
  });

  it('rejects a clip heard as another word or below the floor', async () => {
    const other = setup({ words: () => [{ text: 'skjære', accuracy: 97, error: 'none', phonemes: [] }] });
    expect(await other.make('kjære')).toMatchObject({
      status: 'rejected',
      reason: 'not_heard',
      voice: 'nb-NO-FinnNeural',
      accuracy: null,
    });
    const low = setup({ words: (w) => [{ text: w, accuracy: 41, error: 'none', phonemes: [] }] });
    expect(await low.make('kjære')).toMatchObject({ status: 'rejected', reason: 'not_heard', accuracy: 41 });
  });

  it('is not_available when synthesis is switched off, failed when a model does not answer', async () => {
    const off = setup({ synthesis: Result.fail({ kind: 'disabled' }) });
    expect(await off.make('kjære')).toEqual({ status: 'refused', reason: 'not_available' });
    const down = setup({ speech: Result.fail({ kind: 'error', error: { code: 'provider_timeout' } }) });
    expect(await down.make('kjære')).toEqual({
      status: 'failed',
      errorCode: 'provider_timeout',
      aiCallIds: ['tts-1', 'check-1'],
    });
  });

  it('a minimal-pairs clip is never toneme-checked, whatever its F0 says', async () => {
    const { make, pitch } = setup({ words: heardWith(FIVE), curve: TONE_1 });
    const outcome = await make('bønner');
    expect(outcome).toMatchObject({ status: 'ok', clip: { tone: 2, measure: null } });
    expect(pitch.track).not.toHaveBeenCalled();
  });

  it('a minimal-pairs clip survives an unreadable lexicon, without sounds', async () => {
    const { make } = setup({ words: heardWith(FIVE), lexiconFails: true });
    expect(await make('bønner')).toMatchObject({ status: 'ok', clip: { sounds: null, tone: null } });
  });
});

describe('word clips as trainer references (plan 95, step 1)', () => {
  it("names and times the clip's sounds by the lexicon, as the WAV was synthesized", async () => {
    const { make } = setup({ words: heardWith(THREE) });
    const outcome = await make('hus');
    if (outcome.status !== 'ok') throw new Error(outcome.status);
    expect(outcome.clip.sounds).toEqual([
      { symbol: expect.any(String), startMs: 100, durationMs: 40 },
      { symbol: expect.any(String), startMs: 150, durationMs: 70 },
      { symbol: expect.any(String), startMs: 230, durationMs: 60 },
    ]);
    expect(outcome.clip.sounds!.every((s) => s.symbol.length > 0)).toBe(true);
    const body = toWordClipResponse(outcome);
    expect(body.clip?.sounds).toHaveLength(3);
  });

  it('names the sound a name spelt like the word reads otherwise: kinn starts with ç, not an unnamed one (1.8-150)', async () => {
    const { make } = setup({ words: heardWith(THREE) });
    const outcome = await make('kinn');
    if (outcome.status !== 'ok') throw new Error(outcome.status);
    expect(outcome.clip.sounds!.map((s) => s.symbol)).toEqual(['ç', 'ɪ', 'n']);
  });

  it('does not take a clip read letter by letter as the word: bi has no «be-i» reading to fit (1.8-146)', async () => {
    // Three sounds heard («b-eː-iː») fit only the abbreviation BI, which a reference never reads.
    const { trainer } = setup({ words: heardWith(THREE) });
    expect(await trainer('bi')).toMatchObject({ status: 'rejected', reason: 'not_aligned', tone: null });
  });

  it('keeps bi said as the word: two sounds, one syllable, no toneme to measure', async () => {
    const { trainer, pitch } = setup({ words: heardWith(FIVE.slice(0, 2)) });
    const outcome = await trainer('bi');
    if (outcome.status !== 'ok') throw new Error(outcome.status);
    expect(outcome.clip).toMatchObject({ tone: null, measure: null });
    expect(outcome.clip.sounds!.map((s) => s.symbol)).toEqual(['b', 'iː']);
    expect(pitch.track).not.toHaveBeenCalled();
  });

  it('rejects a trainer clip of a word without a toneme whose sounds fit no reading', async () => {
    const { trainer } = setup({ words: heardWith(FIVE) });
    expect(await trainer('hus')).toMatchObject({ status: 'rejected', reason: 'not_aligned' });
  });

  it('gives no sounds when Azure counts other sounds than the lexicon', async () => {
    const { make } = setup({ words: heardWith(FIVE) });
    expect(await make('hus')).toMatchObject({ status: 'ok', clip: { sounds: null } });
  });

  it('keeps a toneme-2 word whose F0 says toneme 2, with the measure', async () => {
    const { trainer, spans } = setup({ words: heardWith(FIVE), curve: TONE_2 });
    const outcome = await trainer('bønner');
    expect(outcome).toMatchObject({ status: 'ok', clip: { tone: 2, measure: { tone: 2 } } });
    // Measured from the stressed vowel to past the post-tonic one, on the clip itself.
    expect(spans[0]![0]!.startMs).toBe(150);
  });

  it('rejects a toneme-2 word that Finn says as toneme 1 (Q4)', async () => {
    const { trainer } = setup({ words: heardWith(FIVE), curve: TONE_1 });
    expect(await trainer('bønner')).toMatchObject({
      status: 'rejected',
      reason: 'tone_mismatch',
      voice: 'nb-NO-FinnNeural',
      tone: 2,
      measure: { tone: 1 },
      aiCallIds: ['tts-1', 'check-1'],
    });
  });

  it('checks a toneme-1 word too', async () => {
    const said1 = setup({ words: heardWith(FIVE), curve: TONE_1 });
    expect(await said1.trainer('bønder')).toMatchObject({ status: 'ok', clip: { tone: 1, measure: { tone: 1 } } });
    const said2 = setup({ words: heardWith(FIVE), curve: TONE_2 });
    expect(await said2.trainer('bønder')).toMatchObject({ status: 'rejected', reason: 'tone_mismatch' });
  });

  it('keeps a word without a toneme unmeasured', async () => {
    const { trainer, pitch } = setup({ words: heardWith(THREE) });
    expect(await trainer('hus')).toMatchObject({ status: 'ok', clip: { tone: null, measure: null } });
    expect(pitch.track).not.toHaveBeenCalled();
  });

  it('rejects a toned word whose sounds cannot be named, and one with nothing voiced', async () => {
    const unaligned = setup({ words: heardWith(THREE) });
    expect(await unaligned.trainer('bønner')).toMatchObject({ status: 'rejected', reason: 'not_aligned' });
    const silent = setup({ words: heardWith(FIVE), curve: TONE_2.map(() => null) });
    expect(await silent.trainer('bønner')).toMatchObject({ status: 'rejected', reason: 'not_measured' });
  });

  it('refuses before synthesis a word the lexicon cannot vouch for', async () => {
    const { trainer, gateway } = setup();
    expect(await trainer('norskkurset')).toEqual({ status: 'refused', reason: 'not_in_lexicon' });
    expect(await trainer('tømmer')).toEqual({ status: 'refused', reason: 'tone_ambiguous' });
    expect(await setup().make('bønner', 'nb-NO-FinnNeural', 'sv', true)).toEqual({
      status: 'refused',
      reason: 'language_not_supported',
    });
    expect(gateway.callSynthesis).not.toHaveBeenCalled();
  });

  it('fails, paying nothing, when the lexicon is unreadable; fails when the pitch tracker is down', async () => {
    const noLexicon = setup({ lexiconFails: true });
    expect(await noLexicon.trainer('bønner')).toEqual({
      status: 'failed',
      errorCode: 'lexicon_unavailable',
      aiCallIds: [],
    });
    expect(noLexicon.gateway.callSynthesis).not.toHaveBeenCalled();
    const noPitch = setup({ words: heardWith(FIVE), pitchFails: true });
    expect(await noPitch.trainer('bønner')).toEqual({
      status: 'failed',
      errorCode: 'pitch_unavailable',
      aiCallIds: ['tts-1', 'check-1'],
    });
  });
});
