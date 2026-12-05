import { heardNothingInVoice } from './heard-nothing.js';
import type { SpeechFeatures } from './model-features.js';
import type { SpeechResult } from './speech-result.js';
import { levelledWav, silentWav } from './wav.fixture.js';

// Plan 91, 1.8-79: a plain recognizer that hears no word in a voice failed to hear it.

const PLAIN: SpeechFeatures = { languages: ['nb'], wordTimings: true, pronunciation: false, maxAudioSeconds: 120 };
const ASSESSING: SpeechFeatures = { ...PLAIN, pronunciation: true };
const take = (data: Uint8Array, pronunciation = false) => ({ audio: { format: 'wav' as const, data }, pronunciation });
const VOICE = take(
  levelledWav([
    { ms: 500, dbfs: -62 },
    { ms: 2_000, dbfs: -22 },
  ]),
);
const result = (words: string[]): SpeechResult => ({
  transcript: words.join(' '),
  words: words.map((text, i) => ({ text, startMs: i * 500, endMs: i * 500 + 400, confidence: 0.9 })),
  pronunciation: null,
  audioMs: 2_500,
  providerRequestId: null,
  latencyMs: 10,
});

describe('heardNothingInVoice', () => {
  it('fails a plain recognizer that heard no word in a recording with a voice', () => {
    expect(heardNothingInVoice(result([]), VOICE, PLAIN)).toBe(true);
  });

  it('takes any word heard as a hearing', () => {
    expect(heardNothingInVoice(result(['jeg']), VOICE, PLAIN)).toBe(false);
  });

  it('takes nothing heard in silence as the answer it is', () => {
    expect(heardNothingInVoice(result([]), take(silentWav(2_000)), PLAIN)).toBe(false);
  });

  it('leaves a pronunciation assessment’s "nothing matched" to the caller', () => {
    expect(heardNothingInVoice(result([]), { ...VOICE, pronunciation: true }, ASSESSING)).toBe(false);
  });

  it('judges an assessor asked for plain recognition as a plain recognizer', () => {
    expect(heardNothingInVoice(result([]), VOICE, ASSESSING)).toBe(true);
    expect(heardNothingInVoice(result([]), { ...VOICE, pronunciation: true }, PLAIN)).toBe(true);
  });

  it('does not judge a recording it cannot measure', () => {
    expect(heardNothingInVoice(result([]), take(new Uint8Array([1, 2, 3])), PLAIN)).toBe(false);
  });
});
