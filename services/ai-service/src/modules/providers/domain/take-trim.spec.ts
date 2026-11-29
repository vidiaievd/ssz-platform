import type { SpeechResult } from './speech-result.js';
import { MIN_SPEECH_MS, shiftSpeechResult, TRIM_LEAD_MS, TRIM_TAIL_MS, trimTake } from './take-trim.js';
import { wavDurationMs } from './wav.js';
import { levelledWav, silentWav } from './wav.fixture.js';

// Plan 95, step 13a: a trainer take is cut to the voice before Azure, times moved back.

describe('trimTake', () => {
  it('cuts long silence before and after the voice, keeping the margins', () => {
    // The live case of 29.11: 4.1 s, voice only from 1.0 to 1.6 s.
    const take = levelledWav([
      { ms: 1_000, dbfs: -62 },
      { ms: 600, dbfs: -20 },
      { ms: 2_500, dbfs: -62 },
    ]);
    const trimmed = trimTake(take)!;
    expect(trimmed.leadMs).toBe(1_000 - TRIM_LEAD_MS);
    expect(trimmed.speechMs).toBe(600);
    expect(wavDurationMs(trimmed.wav)).toBe(TRIM_LEAD_MS + 600 + TRIM_TAIL_MS);
  });

  it('keeps a take that starts with the voice from its very start', () => {
    const trimmed = trimTake(
      levelledWav([
        { ms: 500, dbfs: -22 },
        { ms: 1_500, dbfs: -60 },
      ]),
    )!;
    expect(trimmed.leadMs).toBe(0);
    expect(wavDurationMs(trimmed.wav)).toBe(500 + TRIM_TAIL_MS);
  });

  it('takes a click at the end (the «stop» press) for no voice', () => {
    const trimmed = trimTake(
      levelledWav([
        { ms: 400, dbfs: -60 },
        { ms: 500, dbfs: -20 },
        { ms: 800, dbfs: -60 },
        { ms: 20, dbfs: -10 },
        { ms: 100, dbfs: -60 },
      ]),
    )!;
    expect(trimmed.speechMs).toBe(500);
    expect(wavDurationMs(trimmed.wav)).toBe(TRIM_LEAD_MS + 500 + TRIM_TAIL_MS);
  });

  it('finds no voice in noise with only a click in it', () => {
    const trimmed = trimTake(
      levelledWav([
        { ms: 2_000, dbfs: -60 },
        { ms: 40, dbfs: -15 },
        { ms: 500, dbfs: -60 },
      ]),
    )!;
    expect(trimmed.speechMs).toBeLessThan(MIN_SPEECH_MS);
  });

  it('keeps a pause inside the word: the voice runs from the first sound to the last', () => {
    const trimmed = trimTake(
      levelledWav([
        { ms: 800, dbfs: -60 },
        { ms: 240, dbfs: -20 },
        { ms: 120, dbfs: -60 }, // the closure of «kk»
        { ms: 80, dbfs: -30 }, // its burst
        { ms: 1_200, dbfs: -60 },
      ]),
    )!;
    expect(trimmed.speechMs).toBe(440);
  });

  it('finds no voice in steady noise or in digital silence', () => {
    expect(trimTake(levelledWav([{ ms: 3_000, dbfs: -55 }]))!.speechMs).toBe(0);
    expect(trimTake(silentWav(1_000))!.speechMs).toBe(0);
  });

  it('does not judge what it cannot read', () => {
    expect(trimTake(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(trimTake(silentWav(30))).toBeNull();
  });
});

describe('shiftSpeechResult', () => {
  const result: SpeechResult = {
    transcript: 'takk',
    words: [{ text: 'takk', startMs: 150, endMs: 700, confidence: 0.9 }],
    pronunciation: {
      accuracy: 70,
      fluency: 80,
      completeness: 100,
      prosody: null,
      words: [
        {
          text: 'takk',
          accuracy: 70,
          error: 'none',
          phonemes: [
            { startMs: 150, durationMs: 60, accuracy: 90 },
            { startMs: 210, durationMs: 200, accuracy: 40 },
          ],
        },
      ],
    },
    audioMs: 1_000,
    providerRequestId: null,
    latencyMs: 300,
  };

  it('moves every time back onto the whole recording, and leaves the billed length', () => {
    const shifted = shiftSpeechResult(result, 850);
    expect(shifted.words[0]).toMatchObject({ startMs: 1_000, endMs: 1_550 });
    expect(shifted.pronunciation!.words[0]!.phonemes.map((p) => p.startMs)).toEqual([1_000, 1_060]);
    expect(shifted.pronunciation!.words[0]!.phonemes[1]!.durationMs).toBe(200);
    expect(shifted.audioMs).toBe(1_000);
  });

  it('is the same result when nothing was cut', () => {
    expect(shiftSpeechResult(result, 0)).toBe(result);
  });
});
