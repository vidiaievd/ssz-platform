import { MAX_TONEME_SCORE, measureToneme, tonemeWindow } from './toneme-feature.js';

type Sound = { startMs: number; durationMs: number; stress: 0 | 1 | 2 | 3 | null };
const sound = (startMs: number, durationMs: number, stress: Sound['stress'] = null): Sound => ({
  startMs,
  durationMs,
  stress,
});

// Azure TTS in «Nå sier jeg … igjen.», heard back by Pronunciation Assessment, F0 from the sidecar
// (step 6b.2 calibration, 02.11): times from the word's start, the curve from the stressed vowel's.
const BONNER_PERNILLE = {
  sounds: [sound(0, 40), sound(50, 70, 2), sound(130, 60), sound(200, 40, 0), sound(250, 40)],
  points: [
    2, 1.7, 1.5, 1.2, 0.8, 0.3, 0.1, 0.1, -0.3, -0.8, -1.4, -1.8, -2.1, -2.3, -2.5, -2.3, -2.2, -2.3, -2.3, -2.3, -2.3,
    -2.4,
  ],
};
const BONDER_ISELIN = {
  sounds: [sound(0, 50), sound(60, 90, 1), sound(160, 60), sound(230, 40, 0), sound(280, 50)],
  points: [
    -0.3, -0.7, -1.1, -1.5, -1.8, -2.2, -2.5, -2.5, -2.7, -2.9, -2.9, -3, -3.1, -3.1, -3.1, -3.2, -3.1, -2.9, -2.7,
    -2.4, -2.2, -2, -1.7, -1.4, -1.4,
  ],
};

describe('tonemeWindow (plan 88, step 6b.2)', () => {
  it('spans the stressed vowel to the end of the post-tonic one, its tail included', () => {
    expect(tonemeWindow(BONNER_PERNILLE.sounds, 1)).toMatchObject({ post: { fromMs: 150, toMs: 220 } });
  });

  it('keeps the post-tonic syllable to the word end as a fallback, and tracks the span to it (1.8-122)', () => {
    // bønner: the coda *r* ends at 290, 240 ms after the stressed vowel's start.
    expect(tonemeWindow(BONNER_PERNILLE.sounds, 1)).toEqual({
      span: { startMs: 50, endMs: 50 + 240 + 30 },
      post: { fromMs: 150, toMs: 220 },
      postFallback: { fromMs: 150, toMs: 270 },
    });
  });

  it('stops the fallback at the next syllable, and has none when the vowel ends the word', () => {
    // kjæresten-like: stressed, post-tonic, consonant, another syllable.
    const four = [sound(0, 40), sound(40, 80, 1), sound(120, 40), sound(160, 50, 0), sound(210, 40), sound(250, 60, 0)];
    expect(tonemeWindow(four, 1)!.postFallback).toEqual({ fromMs: 120, toMs: 210 - 40 + 40 + 30 });
    const fiske = [sound(0, 40), sound(40, 80, 2), sound(120, 60), sound(180, 50), sound(230, 60, 0)];
    expect(tonemeWindow(fiske, 1)).toEqual({
      span: { startMs: 40, endMs: 40 + 190 + 60 + 30 },
      post: { fromMs: 190, toMs: 280 },
      postFallback: null,
    });
  });

  it('has none without a single primary stress or a syllable after it', () => {
    expect(tonemeWindow(BONNER_PERNILLE.sounds, null)).toBeNull();
    expect(tonemeWindow([sound(0, 40), sound(40, 120, 1), sound(160, 50)], 1)).toBeNull();
  });
});

describe('measureToneme (§0.5c)', () => {
  it('hears toneme 2 in a high onset over a low post-tonic vowel (bønner)', () => {
    const window = tonemeWindow(BONNER_PERNILLE.sounds, 1)!;
    const measure = measureToneme({ points: BONNER_PERNILLE.points }, 10, window)!;
    expect(measure.tone).toBe(2);
    expect(measure.score).toBeCloseTo(3.3, 1);
  });

  it('hears toneme 1 where the onset sits no higher than the post-tonic vowel (bønder)', () => {
    const window = tonemeWindow(BONDER_ISELIN.sounds, 1)!;
    const measure = measureToneme({ points: BONDER_ISELIN.points }, 10, window)!;
    expect(measure.tone).toBe(1);
    expect(measure.score).toBeLessThan(1.5);
  });

  it('leaves the first 20 ms out: a voiceless onset lifts them', () => {
    const window = { span: { startMs: 0, endMs: 200 }, post: { fromMs: 150, toMs: 200 }, postFallback: null };
    const points = [9, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(measureToneme({ points }, 10, window)!.onset).toBe(0);
  });

  it('is unsure between the bounds', () => {
    const window = { span: { startMs: 0, endMs: 200 }, post: { fromMs: 150, toMs: 200 }, postFallback: null };
    const points = [2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
    expect(measureToneme({ points }, 10, window)).toMatchObject({ score: 2, tone: null });
  });

  it('takes the first voiced frames up to 100 ms when the onset window is voiceless (alle, step 9.2)', () => {
    const window = { span: { startMs: 0, endMs: 300 }, post: { fromMs: 240, toMs: 300 }, postFallback: null };
    // Iselin's «alle» after «jeg»: the vowel's first 60 ms come back unvoiced.
    const points = [null, null, null, null, null, null, 3.3, 3.6, 3.6, 3.3, 2.8, 2, 1.2, 0.3, -0.5, -1.3, -2];
    points.push(-2.7, -3.2, -3.6, -3.8, -4, -4, -3.9, -3.3, -2.7, -2.2, -1.9, -1.6, -1.2);
    expect(measureToneme({ points }, 10, window)).toMatchObject({ onset: 3.45, tone: 2 });
  });

  it('keeps the onset window when it has a voiced frame: the fallback does not move a measured onset', () => {
    const window = { span: { startMs: 0, endMs: 200 }, post: { fromMs: 150, toMs: 200 }, postFallback: null };
    const points = [null, null, null, null, null, 1, 5, 5, 5, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(measureToneme({ points }, 10, window)!.onset).toBe(1);
  });

  it('reads the post-tonic syllable to its end when its vowel has no voice (onkel, 1.8-122)', () => {
    // A reduced *e* said as a syllabic *l*: Azure's 20 ms *e* sits in the *k*'s release.
    const window = { span: { startMs: 0, endMs: 300 }, post: { fromMs: 200, toMs: 250 }, postFallback: { fromMs: 200, toMs: 300 } };
    const points: (number | null)[] = [null, null, 0, 0, 0, 0, -1, -2, -3, -3, null, null, null, null];
    points.push(null, null, null, null, null, null, null, null, null, null, null, -1, -1, -1, -1, -1);
    expect(measureToneme({ points }, 10, window)).toMatchObject({ onset: 0, post: -1, score: 1, tone: 1 });
    expect(measureToneme({ points }, 10, { ...window, postFallback: null })).toBeNull();
  });

  it('keeps the post-tonic vowel when it is voiced: the fallback does not move a measured level', () => {
    const window = { span: { startMs: 0, endMs: 300 }, post: { fromMs: 150, toMs: 200 }, postFallback: { fromMs: 150, toMs: 300 } };
    const points = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -3, -3, -3, -3, -3, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
    expect(measureToneme({ points }, 10, window)!.post).toBe(-3);
  });

  it('takes a score of an octave for the tracker\'s error, not a toneme (fiske 17.24, onkel −11.37)', () => {
    const window = { span: { startMs: 0, endMs: 200 }, post: { fromMs: 150, toMs: 200 }, postFallback: null };
    const high = [0, 0, 12, 12, 12, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const low = [0, 0, -11.7, -11.7, -11.7, -11.7, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.3, -0.3, -0.3, -0.3, -0.3];
    expect(measureToneme({ points: high }, 10, window)).toBeNull();
    expect(measureToneme({ points: low }, 10, window)).toBeNull();
    const nearly = high.map((p) => (p === 12 ? MAX_TONEME_SCORE - 0.5 : p));
    expect(measureToneme({ points: nearly }, 10, window)).toMatchObject({ score: 9.5, tone: 2 });
  });

  it('measures nothing without a voiced onset or post-tonic vowel', () => {
    const window = { span: { startMs: 0, endMs: 200 }, post: { fromMs: 150, toMs: 200 }, postFallback: null };
    const silentOnset = [1, 1, null, null, null, null, null, null, null, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const silentPost = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, null, null, null, null, null];
    expect(measureToneme({ points: silentOnset }, 10, window)).toBeNull();
    expect(measureToneme({ points: silentPost }, 10, window)).toBeNull();
  });
});
