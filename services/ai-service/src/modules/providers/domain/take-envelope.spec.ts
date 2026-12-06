import { ENVELOPE_STEP_MS, takeEnvelope } from './take-envelope.js';
import { levelledWav, silentWav } from './wav.fixture.js';

// Plan 91, 1.8-107: the take's loudness in 20 ms frames, on the axis of the whole recording.

describe('takeEnvelope', () => {
  it('draws the whole take in 20 ms frames, the loudest at 1', () => {
    const envelope = takeEnvelope(
      levelledWav([
        { ms: 1_000, dbfs: -60 },
        { ms: 600, dbfs: -20 },
        { ms: 400, dbfs: -60 },
      ]),
    )!;
    expect(envelope.stepMs).toBe(ENVELOPE_STEP_MS);
    expect(envelope.levels).toHaveLength(2_000 / ENVELOPE_STEP_MS);
    // The voice from 1.0 to 1.6 s — frames 50…79 — is the loudest; the noise is 40 dB under it.
    expect(envelope.levels.slice(51, 79).every((l) => l > 0.95)).toBe(true);
    expect(envelope.levels.slice(0, 49).every((l) => l < 0.02)).toBe(true);
    expect(envelope.levels.slice(81).every((l) => l < 0.02)).toBe(true);
    expect(Math.max(...envelope.levels)).toBe(1);
  });

  it('counts the last, partial frame', () => {
    expect(takeEnvelope(levelledWav([{ ms: 1_010, dbfs: -20 }]))!.levels).toHaveLength(51);
  });

  it('is all zeros for digital silence', () => {
    expect(takeEnvelope(silentWav(200))!.levels).toEqual(new Array(10).fill(0));
  });

  it('does not draw what it cannot read or a take too long to be one', () => {
    expect(takeEnvelope(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(takeEnvelope(silentWav(25_000))).toBeNull();
  });
});
