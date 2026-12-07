import { ENVELOPE_STEP_MS, takeEnvelope } from './take-envelope.js';
import { levelledWav, silentWav } from './wav.fixture.js';

// Plan 91, 1.8-107 / 1.8-121: the take's loudness (RMS) in 10 ms frames, on the axis of the whole recording.

describe('takeEnvelope', () => {
  it('draws the whole take in 10 ms frames, the loudest at 1', () => {
    const envelope = takeEnvelope(
      levelledWav([
        { ms: 1_000, dbfs: -60 },
        { ms: 600, dbfs: -20 },
        { ms: 400, dbfs: -60 },
      ]),
    )!;
    expect(envelope.stepMs).toBe(ENVELOPE_STEP_MS);
    expect(envelope.levels).toHaveLength(2_000 / ENVELOPE_STEP_MS);
    // The voice from 1.0 to 1.6 s — frames 100…159 — is the loudest; the noise is 40 dB under it.
    expect(envelope.levels.slice(101, 159).every((l) => l > 0.9)).toBe(true);
    expect(envelope.levels.slice(0, 99).every((l) => l < 0.02)).toBe(true);
    expect(envelope.levels.slice(161).every((l) => l < 0.02)).toBe(true);
    expect(Math.max(...envelope.levels)).toBe(1);
  });

  it('counts the last, partial frame', () => {
    expect(takeEnvelope(levelledWav([{ ms: 1_005, dbfs: -20 }]))!.levels).toHaveLength(101);
  });

  it('is all zeros for digital silence', () => {
    expect(takeEnvelope(silentWav(200))!.levels).toEqual(new Array(20).fill(0));
  });

  it('measures a frame by its power, not its single loudest sample', () => {
    // A frame of -20 dBFS against one of -26 dBFS: half the amplitude, about half the bar.
    const levels = takeEnvelope(levelledWav([{ ms: 100, dbfs: -20 }, { ms: 100, dbfs: -26 }]))!.levels;
    expect(levels[12]).toBeCloseTo(0.5, 1);
  });

  it('does not draw what it cannot read or a take too long to be one', () => {
    expect(takeEnvelope(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(takeEnvelope(silentWav(25_000))).toBeNull();
  });
});
