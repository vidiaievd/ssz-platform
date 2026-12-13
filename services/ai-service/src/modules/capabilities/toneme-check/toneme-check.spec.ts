import type { AiGateway } from '../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../ledger/domain/ai-call.js';
import type { IPitchTracker, PitchSpan } from '../../pronunciation/application/ports/pitch-tracker.js';
import type { IPronunciationLexiconReader } from '../../pronunciation/application/ports/pronunciation-lexicon.reader.js';
import type { LexiconVariant } from '../../pronunciation/domain/align-word.js';
import type { PronouncedWord } from '../../providers/domain/speech-result.js';
import { Result } from '../../../shared/kernel/result.js';
import type {
  IRecordingAudioSource,
  RecordingAudio,
} from '../voice-review/application/ports/recording-audio.source.js';
import type { IReferenceClipSource, ReferenceClipAudio } from './application/ports/reference-clip.source.js';
import { CheckTonemeCommand, type TonemeCheckRequest } from './application/check-toneme/check-toneme.command.js';
import { CheckTonemeHandler, MIN_TAKE_WORD_ACCURACY } from './application/check-toneme/check-toneme.handler.js';
import type { StoredReference } from './domain/stored-reference.js';
import type {
  ITonemeMeasurementRecorder,
  TonemeMeasurement,
} from './application/ports/toneme-measurement.recorder.js';
import { BENCH_93_FRAMES } from '../../pronunciation/domain/frame-range.fixture.js';
import { FRAME_END_MARGIN_MS } from '../../pronunciation/domain/frame-range.js';
import type { ISoundSessionLimiter } from '../sound-session/application/ports/sound-session.limiter.js';
import type { IWordHearing } from '../../pronunciation/application/ports/word-hearing.js';
import { TRUSTED_TAKE_WORD_ACCURACY } from '../../pronunciation/domain/word-hearing.js';
import { SOUND_SESSION_SURFACE } from '../sound-session/domain/sound-session.js';

const LEXICON: Record<string, LexiconVariant[]> = {
  bønner: [{ nofabet: 'B OEH2 N AX0 R' }],
  hus: [{ nofabet: 'H UU1 S' }],
  tømmer: [
    { nofabet: 'T OEH1 M AX0 R', pos: 'NN' },
    { nofabet: 'T OEH2 M AX0 R', pos: 'VB' },
  ],
};

// Not a WAV: its level is not read, so the take counts as audible. The first byte tells the takes apart.
const TAKE = new Uint8Array([1, 0, 0, 0]);
const CLIP = new Uint8Array([2, 0, 0, 0]);

/** A real WAV of silence: 16-bit, 16 kHz, mono, half a second. */
function silentWav(): Uint8Array {
  const samples = 8000;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(16000, 24);
  buffer.writeUInt32LE(32000, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return new Uint8Array(buffer);
}

const BONNER: StoredReference = {
  word: 'bønner',
  sentence: 'Nå sier jeg bønner igjen.',
  tone: 2,
  wordSpan: { startMs: 820, endMs: 1240 },
  stressedVowel: { startMs: 870, endMs: 940 },
  score: 3.3,
  voice: 'nb-NO-PernilleNeural',
  frameRange: 7.18,
};

// The learner's word starts 800 ms into the take; the stressed vowel at 850.
const PHONEMES = [
  [800, 40],
  [850, 70],
  [930, 60],
  [1000, 40],
  [1050, 40],
].map(([startMs, durationMs]) => ({ startMs: startMs!, durationMs: durationMs!, accuracy: 90 }));
// From the stressed vowel on. Toneme 2 as Pernille said it (score 3.3); flat and rising — toneme 1 (score −3).
const TONE_2 = [
  2, 1.7, 1.5, 1.2, 0.8, 0.3, 0.1, 0.1, -0.3, -0.8, -1.4, -1.8, -2.1, -2.3, -2.5, -2.3, -2.2, -2.3, -2.3, -2.3, -2.3,
  -2.4, -2.4,
];
const RISING = Array.from({ length: 27 }, (_, i) => (i < 15 ? -2 : 1));

function heard(word: string, phonemes = PHONEMES): PronouncedWord[] {
  const other = (text: string): PronouncedWord => ({ text, accuracy: 99, error: 'none', phonemes: [] });
  return [
    other('nå'),
    other('sier'),
    other('jeg'),
    { text: word, accuracy: 92, error: 'none', phonemes },
    other('igjen'),
  ];
}

interface Setup {
  words?: PronouncedWord[];
  learnerCurve?: Array<number | null>;
  reference?: ReferenceClipAudio;
  recording?: RecordingAudio;
  speech?: unknown;
  pitchFails?: boolean;
  sessionTakeAllowed?: boolean;
  /** Azure's timed words of the take (`SpeechResult.words`); default: none. */
  timed?: Array<{ text: string; startMs: number; endMs: number; confidence: null }>;
  /** F0 of each carrier word asked for after the melody, per take (1 the learner's, 2 the reference). */
  frame?: Record<number, Array<Array<number | null>>>;
  recordFails?: boolean;
  /** What NB-Whisper wrote down (OQ-151); `'down'` = the sidecar does not answer. Default: the carrier with the word. */
  hearing?: string[] | 'down';
}

function setup(options: Setup = {}) {
  const contexts: CallContext[] = [];
  const spans: Array<{ take: number; spans: PitchSpan[] }> = [];
  const gateway = {
    callSpeech: jest.fn(async (_c: string, context: CallContext, request: { referenceText: string }) => {
      contexts.push(context);
      const word = request.referenceText.split(' ')[3]!;
      const words = options.words ?? heard(word);
      const routed =
        (options.speech as never) ??
        Result.ok({
          result: {
            transcript: '',
            words: options.timed ?? [],
            pronunciation: { accuracy: 92, fluency: 90, completeness: 100, prosody: null, words },
          },
        });
      return { routed, recorded: { callId: 'heard-1', cost: null, credits: '0.0006' }, latencyMs: 5 };
    }),
  };
  const lexicon: IPronunciationLexiconReader = {
    variantsOf: jest.fn(
      async (_l: string, words: readonly string[]) =>
        new Map(words.filter((w) => LEXICON[w]).map((w) => [w, LEXICON[w]!])),
    ),
  };
  const pitch: IPitchTracker = {
    track: jest.fn(async (wav: Buffer, asked: readonly PitchSpan[]) => {
      if (options.pitchFails) throw new Error('Pitch tracker answered 404');
      // 1 is the learner's take; anything else (CLIP, a real WAV) the reference.
      const who = wav[0] === 1 ? 1 : 2;
      spans.push({ take: who, spans: [...asked] });
      const points = who === 1 ? (options.learnerCurve ?? TONE_2) : TONE_2;
      const frame = options.frame?.[who] ?? [];
      const curves = asked.map((span, i) => ({ ...span, points: i === 0 ? points : (frame[i - 1] ?? []) }));
      return { durationMs: 2250, referenceHz: 180, stepMs: 10, curves };
    }),
  };
  const recordings: IRecordingAudioSource = {
    fetch: jest.fn(async () => options.recording ?? { kind: 'ready' as const, wav: TAKE }),
  };
  const references: IReferenceClipSource = {
    fetch: jest.fn(async () => options.reference ?? { kind: 'ready' as const, wav: CLIP, reference: BONNER }),
  };
  const sessionTakes: string[] = [];
  const sessions: ISoundSessionLimiter = {
    begin: async () => ({ allowed: true }),
    take: async (sessionId) => {
      sessionTakes.push(sessionId);
      return options.sessionTakeAllowed ?? true;
    },
  };
  const kept: TonemeMeasurement[] = [];
  const measurements: ITonemeMeasurementRecorder = {
    record: async (m) => {
      if (options.recordFails) throw new Error('db down');
      kept.push(m);
    },
  };
  const hearing = {
    hear: jest.fn(async (_wav: Buffer, _language: string) => {
      if (options.hearing === 'down') throw new Error('Word hearing answered 503');
      return options.hearing ?? ['nå', 'sier', 'jeg', 'bønner', 'igjen'];
    }),
  } satisfies IWordHearing;
  const handler = new CheckTonemeHandler(
    gateway as unknown as AiGateway,
    lexicon,
    pitch,
    recordings,
    references,
    sessions,
    measurements,
    hearing,
  );
  const check = (request: Partial<TonemeCheckRequest> = {}) =>
    handler.execute(
      new CheckTonemeCommand({
        schoolId: 'school-1',
        userId: 'learner-1',
        language: 'nb',
        word: 'bønner',
        recordingAssetId: 'take-1',
        referenceAssetId: 'clip-1',
        sessionId: null,
        exerciseId: null,
        ...request,
      }),
    );
  return { check, gateway, pitch, hearing, contexts, spans, sessionTakes, kept };
}

describe('toneme check (plan 88, step 8.3)', () => {
  it('compares the take with the reference under the school’s ai.practice and gives both melodies', async () => {
    const { check, contexts, spans } = setup();
    const outcome = await check();

    expect(outcome).toMatchObject({
      status: 'ok',
      word: 'bønner',
      sentence: 'Nå sier jeg bønner igjen.',
      accuracy: 92,
      comparison: {
        tone: 2,
        referenceScore: 3.3,
        learner: { score: 3.3, tone: null },
        gap: 0,
        verdict: { kind: 'like_reference' },
        // No timed words in this take: its range is not measured; the reference's is its self-check's.
        frameRange: { learner: null, reference: 7.18 },
      },
      melody: { stepMs: 10, learner: TONE_2, reference: TONE_2 },
      // П-25 / 1.8-120: the change inside the stressed vowel, then the step from each take's score.
      syllables: { labels: ['bøn', 'ner'], reference: ['down', 'down'], learner: ['down', 'down'] },
      atomRef: null,
      aiCallIds: ['heard-1'],
    });
    // Both from the stressed vowel to the word's end and its tail.
    expect(spans).toEqual([
      { take: 1, spans: [{ startMs: 850, endMs: 1120 }] },
      { take: 2, spans: [{ startMs: 870, endMs: 1270 }] },
    ]);
    expect(contexts).toEqual([
      {
        payer: { type: 'workspace', id: 'school-1' },
        actor: { userId: 'learner-1', role: 'student' },
        surface: 'pronunciation_drill',
        subject: null,
      },
    ]);
  });

  it('says the other toneme with its atom, the learner paying without a school', async () => {
    const { check, contexts } = setup({ learnerCurve: RISING });
    expect(await check({ schoolId: null })).toMatchObject({
      status: 'ok',
      comparison: { learner: { score: -3, tone: 1 }, gap: -6.3, verdict: { kind: 'other_tone', heardAs: 1 } },
      syllables: { reference: ['down', 'down'], learner: ['level', 'up'] },
      atomRef: { atomType: 'sound', atomId: 'nb:tone' },
    });
    expect(contexts[0]!.payer).toEqual({ type: 'user', id: 'learner-1' });
  });

  it('gives the melodies without a verdict when the take is not voiced where the toneme is', async () => {
    const unvoiced = TONE_2.map((p, i) => (i < 10 ? null : p));
    expect(await setup({ learnerCurve: unvoiced }).check()).toMatchObject({
      status: 'ok',
      comparison: { learner: null, gap: null, verdict: { kind: 'not_measured' } },
      melody: { learner: unvoiced },
      // The stressed syllable is unvoiced: no scheme, the verdict line alone.
      syllables: null,
      atomRef: null,
    });
  });

  it('draws the scheme of a measured toneme whose stressed vowel has too little voice, its first arrow the reference’s (1.8-127)', async () => {
    // Two voiced frames inside the stressed vowel (70 ms): its own direction is not read.
    const shortVowel = TONE_2.map((p, i) => (i < 7 && i !== 0 && i !== 6 ? null : p));
    expect(await setup({ learnerCurve: shortVowel }).check()).toMatchObject({
      status: 'ok',
      comparison: { verdict: { kind: 'like_reference' } },
      syllables: { labels: ['bøn', 'ner'], reference: ['down', 'down'], learner: ['down', 'down'] },
    });
  });

  it.each([
    ['tømmer', 'nb', 'tone_ambiguous'],
    ['hus', 'nb', 'no_toneme'],
    ['sjiraff', 'nb', 'not_in_lexicon'],
    ['to ord', 'nb', 'not_a_word'],
    ['beans', 'en', 'language_not_supported'],
  ])('refuses «%s» (%s) before any call: %s', async (word, language, reason) => {
    const { check, gateway } = setup();
    expect(await check({ word, language })).toEqual({ status: 'refused', reason });
    expect(gateway.callSpeech).not.toHaveBeenCalled();
  });

  it.each<[string, ReferenceClipAudio, unknown]>([
    ['not a reference clip', { kind: 'not_a_reference' }, { status: 'refused', reason: 'not_a_reference' }],
    ['a clip kept unmeasured', { kind: 'no_toneme' }, { status: 'refused', reason: 'no_toneme' }],
    [
      'a clip of another word',
      { kind: 'ready', wav: CLIP, reference: { ...BONNER, word: 'bønder', tone: 1 } },
      { status: 'refused', reason: 'not_a_reference' },
    ],
    [
      'a clip media is still processing',
      { kind: 'pending' },
      { status: 'failed', errorCode: 'reference_not_ready', aiCallIds: [] },
    ],
    ['no clip', { kind: 'missing' }, { status: 'failed', errorCode: 'reference_missing', aiCallIds: [] }],
  ])('pays nothing for %s', async (_label, reference, expected) => {
    const { check, gateway } = setup({ reference });
    expect(await check()).toEqual(expected);
    expect(gateway.callSpeech).not.toHaveBeenCalled();
  });

  it.each<[string, RecordingAudio, string]>([
    ['missing', { kind: 'missing' }, 'recording_missing'],
    ['not ready', { kind: 'pending' }, 'recording_not_ready'],
    ['silent', { kind: 'ready', wav: silentWav() }, 'recording_inaudible'],
  ])('pays nothing for a take %s', async (_label, recording, errorCode) => {
    const { check, gateway } = setup({ recording });
    expect(await check()).toEqual({ status: 'failed', errorCode, aiCallIds: [] });
    expect(gateway.callSpeech).not.toHaveBeenCalled();
  });

  it('tells a word not heard from sounds that are not the word’s', async () => {
    const missing = heard('bønner').filter((w) => w.text !== 'bønner');
    expect(await setup({ words: missing }).check()).toEqual({
      status: 'unheard',
      reason: 'word_not_heard',
      accuracy: null,
      aiCallIds: ['heard-1'],
    });
    expect(await setup({ words: heard('bønner', PHONEMES.slice(0, 4)) }).check()).toMatchObject({
      status: 'unheard',
      reason: 'sounds_not_aligned',
      accuracy: 92,
    });
  });

  // A take of «lampe» against «bønner» on dev: Azure laid bønner's sounds over it at accuracy 0.
  it('takes another word laid over the carrier for a word not heard, and keeps nothing', async () => {
    const words = heard('bønner').map((w) =>
      w.text === 'bønner' ? { ...w, accuracy: MIN_TAKE_WORD_ACCURACY - 1, error: 'mispronunciation' as const } : w,
    );
    // NB-Whisper heard what was said: «lampe».
    const { check, kept } = setup({ words, hearing: ['nå', 'sier', 'jeg', 'lampe', 'igjen'] });
    expect(await check()).toEqual({
      status: 'unheard',
      reason: 'word_not_heard',
      accuracy: MIN_TAKE_WORD_ACCURACY - 1,
      aiCallIds: ['heard-1'],
    });
    expect(kept).toEqual([]);
  });

  describe('second hearing (plan 91, OQ-151)', () => {
    const at = (accuracy: number) =>
      heard('bønner').map((w) => (w.text === 'bønner' ? { ...w, accuracy } : w));

    it('judges a take Azure is unsure of when NB-Whisper heard the word, from the same take', async () => {
      const { check, hearing } = setup({ words: at(60) });
      expect(await check()).toMatchObject({ status: 'ok', accuracy: 60, comparison: { verdict: { kind: 'like_reference' } } });
      expect(hearing.hear).toHaveBeenCalledWith(Buffer.from(TAKE), 'nb');
    });

    it('takes another word Azure laid the sounds over for a word not heard (1.8-151: fisken said for fiske)', async () => {
      const { check, kept } = setup({ words: at(70), hearing: ['nå', 'sier', 'jeg', 'bønder', 'igjen'] });
      expect(await check()).toEqual({ status: 'unheard', reason: 'word_not_heard', accuracy: 70, aiCallIds: ['heard-1'] });
      expect(kept).toEqual([]);
    });

    it('does not wait for the second hearing when Azure is sure of the word', async () => {
      const { check } = setup({ words: at(TRUSTED_TAKE_WORD_ACCURACY), hearing: ['noe', 'annet'] });
      expect(await check()).toMatchObject({ status: 'ok', accuracy: TRUSTED_TAKE_WORD_ACCURACY });
    });

    it('judges a take below Azure’s floor that NB-Whisper heard as the word', async () => {
      expect(await setup({ words: at(MIN_TAKE_WORD_ACCURACY - 5) }).check()).toMatchObject({ status: 'ok' });
    });

    it('falls back to Azure’s floor alone when NB-Whisper does not answer', async () => {
      expect(await setup({ words: at(60), hearing: 'down' }).check()).toMatchObject({ status: 'ok', accuracy: 60 });
      expect(await setup({ words: at(MIN_TAKE_WORD_ACCURACY - 1), hearing: 'down' }).check()).toMatchObject({
        status: 'unheard',
        reason: 'word_not_heard',
      });
    });
  });

  it('maps a gateway that does not answer as a rehearsal does', async () => {
    const quota = setup({ speech: Result.fail({ kind: 'refused', code: 'quota_exhausted' }) });
    expect(await quota.check()).toEqual({ status: 'refused', reason: 'pool_empty' });
    const off = setup({ speech: Result.fail({ kind: 'disabled', binding: null, attempts: [] }) });
    expect(await off.check()).toEqual({ status: 'refused', reason: 'not_available' });
    const timeout = setup({ speech: Result.fail({ kind: 'error', error: { code: 'timeout' }, attempts: [] }) });
    expect(await timeout.check()).toEqual({ status: 'failed', errorCode: 'timeout', aiCallIds: ['heard-1'] });
  });

  it("a session's take: its own surface, counted against the session (plan 86, step 14.1)", async () => {
    const { check, contexts, sessionTakes } = setup();
    expect((await check({ sessionId: 'session-1' })).status).toBe('ok');
    expect(contexts[0]!.surface).toBe(SOUND_SESSION_SURFACE);
    expect(sessionTakes).toEqual(['session-1']);

    const drill = setup();
    await drill.check();
    expect(drill.contexts[0]!.surface).toBe('pronunciation_drill');
    expect(drill.contexts[0]!.subject).toBeNull();
    expect(drill.sessionTakes).toEqual([]);
  });

  it("puts a session's probe on the ledger when the take names it (plan 86, step 14.2)", async () => {
    const { check, contexts } = setup();
    await check({ sessionId: '6f15a6fe-8702-47de-b955-849c7235556d', exerciseId: '09995f07-5758-4dc4-ab6c-75564c10adfe' });
    expect(contexts[0]!.subject).toEqual({ exerciseId: '09995f07-5758-4dc4-ab6c-75564c10adfe', checkId: expect.any(String) });
  });

  it("refuses a session's take past the session's takes before the paid call", async () => {
    const { check, gateway } = setup({ sessionTakeAllowed: false });
    expect(await check({ sessionId: 'session-1' })).toEqual({ status: 'refused', reason: 'session_limit' });
    expect(gateway.callSpeech).not.toHaveBeenCalled();
  });

  it('fails with the paid call’s id when the tracker does not answer', async () => {
    expect(await setup({ pitchFails: true }).check()).toEqual({
      status: 'failed',
      errorCode: 'pitch_unavailable',
      aiCallIds: ['heard-1'],
    });
  });

  describe("the voices' ranges in the carrier (plan 88, step 9.5)", () => {
    const TIMED = [
      { text: 'nå', startMs: 100, endMs: 300, confidence: null },
      { text: 'sier', startMs: 300, endMs: 560, confidence: null },
      { text: 'jeg', startMs: 560, endMs: 790, confidence: null },
      { text: 'bønner', startMs: 800, endMs: 1090, confidence: null },
      { text: 'igjen', startMs: 1100, endMs: 1500, confidence: null },
    ];
    const OWNER = BENCH_93_FRAMES['owner_w01_own']!;

    it('measures the take on its carrier words and keeps the measurement, the verdict untouched', async () => {
      const { check, spans, kept } = setup({ timed: TIMED, frame: { 1: OWNER.curves.map((c) => c.points) } });
      const outcome = await check({ sessionId: 'session-1' });

      expect(outcome).toMatchObject({
        status: 'ok',
        comparison: { verdict: { kind: 'like_reference' }, frameRange: { learner: OWNER.range, reference: 7.18 } },
      });
      // The word itself is not in the frame; the reference measured at its self-check is not tracked again.
      expect(spans[0]!.spans).toEqual([
        { startMs: 850, endMs: 1120 },
        { startMs: 100, endMs: 300 },
        { startMs: 300, endMs: 560 },
        { startMs: 560, endMs: 790 },
        { startMs: 1100, endMs: 1500 },
      ]);
      expect(spans[1]!.spans).toEqual([{ startMs: 870, endMs: 1270 }]);
      expect(kept).toEqual([
        {
          aiCallId: 'heard-1',
          language: 'nb',
          word: 'bønner',
          tone: 2,
          learnerScore: 3.3,
          learnerFrameRange: OWNER.range,
          referenceScore: 3.3,
          referenceFrameRange: 7.18,
          referenceVoice: 'nb-NO-PernilleNeural',
          verdict: 'like_reference',
          sessionId: 'session-1',
          measuredAt: expect.any(Date),
        },
      ]);
    });

    it('measures a reference kept before 9.5 on everything around its word', async () => {
      const reference: ReferenceClipAudio = {
        kind: 'ready',
        wav: silentWav(), // 500 ms
        reference: { ...BONNER, wordSpan: { startMs: 100, endMs: 300 }, stressedVowel: { startMs: 150, endMs: 200 }, frameRange: null },
      };
      const pernille = BENCH_93_FRAMES['synth_w01_Pernille']!.curves.map((c) => c.points);
      const { check, spans } = setup({ reference, frame: { 2: [pernille.slice(0, 2).flat(), pernille.slice(2).flat()] } });
      const outcome = await check();
      expect(spans[1]!.spans).toEqual([
        { startMs: 150, endMs: 330 },
        { startMs: 0, endMs: 100 },
        // Clear of the clip's end: the sidecar's own length can be a millisecond shorter.
        { startMs: 300, endMs: 500 - FRAME_END_MARGIN_MS },
      ]);
      expect(outcome).toMatchObject({ comparison: { frameRange: { reference: BENCH_93_FRAMES['synth_w01_Pernille']!.range } } });
    });

    it('keeps an unmeasured take too, and answers when the measurement cannot be kept', async () => {
      const unvoiced = TONE_2.map((p, i) => (i < 10 ? null : p));
      const notMeasured = setup({ learnerCurve: unvoiced });
      await notMeasured.check();
      expect(notMeasured.kept).toMatchObject([{ learnerScore: null, verdict: 'not_measured', sessionId: null }]);

      expect((await setup({ recordFails: true }).check()).status).toBe('ok');
    });

    it('keeps nothing for a take whose word was not heard', async () => {
      const missing = heard('bønner').filter((w) => w.text !== 'bønner');
      const { check, kept } = setup({ words: missing });
      await check();
      expect(kept).toEqual([]);
    });
  });
});
