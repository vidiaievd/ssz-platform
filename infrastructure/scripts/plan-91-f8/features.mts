/*
 * What a detector could read every poll, on each platform:
 *   - web: the analyser's time-domain window (`getFloatTimeDomainData`, fftSize 2048 at 48 kHz ≈ 43 ms) —
 *     its RMS in dBFS and its periodicity (voicing);
 *   - android today: `getMaxAmplitude` since the last poll in dBFS (no PCM, no voicing);
 *   - android with PCM (AudioRecord): the same as the web, over the whole 90 ms.
 */
import { SR } from './audio.mts';

export interface Reading {
  atMs: number;
  /** Loudness, dBFS (−Infinity = the meter's 0). */
  db: number;
  /** Normalised autocorrelation peak over 2.5–12.5 ms lags (80–400 Hz), 0..1; null — the meter cannot tell. */
  voicing: number | null;
}

/** Normalised autocorrelation of the window, best lag in the voice's F0 range. Mean removed, 1 kHz low-passed. */
export function voicingOf(x: Float32Array, from: number, to: number): number {
  const n = to - from;
  if (n < 200) return 0;
  // A one-pole low-pass at ~1 kHz keeps the harmonics that carry F0 and drops hiss.
  const y = new Float64Array(n);
  const a = Math.exp((-2 * Math.PI * 1000) / SR);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[from + i]!;
  mean /= n;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    prev = (1 - a) * (x[from + i]! - mean) + a * prev;
    y[i] = prev;
  }
  const minLag = Math.floor(SR / 400), maxLag = Math.ceil(SR / 80);
  let best = 0;
  for (let lag = minLag; lag <= maxLag && lag < n / 2; lag++) {
    let xy = 0, xx = 0, yy = 0;
    for (let i = 0; i + lag < n; i++) {
      xy += y[i]! * y[i + lag]!;
      xx += y[i]! * y[i]!;
      yy += y[i + lag]! * y[i + lag]!;
    }
    const r = xy / Math.sqrt(xx * yy + 1e-20);
    if (r > best) best = r;
  }
  return best;
}

export function webReadings(x: Float32Array, pollMs: number, withVoicing = true): Reading[] {
  const win = Math.round(0.0427 * SR);
  const out: Reading[] = [];
  for (let t = pollMs; ; t += pollMs) {
    const end = Math.round((t / 1000) * SR);
    if (end > x.length) break;
    const from = Math.max(0, end - win);
    let s = 0;
    for (let i = from; i < end; i++) s += x[i]! * x[i]!;
    out.push({
      atMs: t,
      db: 10 * Math.log10(s / (end - from) + 1e-12),
      voicing: withVoicing ? voicingOf(x, from, end) : null,
    });
  }
  return out;
}

export function androidReadings(x: Float32Array, pollMs: number, pcm: boolean, fadeIn = true): Reading[] {
  const out: Reading[] = [];
  let from = 0;
  for (let t = pollMs, k = 0; ; t += pollMs, k++) {
    const end = Math.round((t / 1000) * SR);
    if (end > x.length) break;
    const g = (i: number) => (fadeIn && i / SR < 1 ? 10 ** ((-14 * (1 - i / SR)) / 20) : 1);
    let peak = 0, s = 0;
    for (let i = from; i < end; i++) {
      const v = x[i]! * g(i);
      peak = Math.max(peak, Math.abs(v));
      s += v * v;
    }
    if (pcm) {
      // With AudioRecord the module sees every sample: RMS of the 90 ms and its voicing (the last 43 ms).
      out.push({
        atMs: t,
        db: 10 * Math.log10(s / (end - from) + 1e-12),
        voicing: voicingOf(x, Math.max(from, end - Math.round(0.0427 * SR)), end),
      });
    } else {
      out.push({ atMs: t, db: k === 0 || peak <= 0 ? -Infinity : 20 * Math.log10(peak), voicing: null });
    }
    from = end;
  }
  return out;
}
