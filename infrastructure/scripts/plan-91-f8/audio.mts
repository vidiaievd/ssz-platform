/*
 * Ф8 harness: WAV in, mixes, and the two meters the auto-stop is fed today — the web's AnalyserNode
 * bands and Android's `getMaxAmplitude` — emulated on the mix so the current rule can be scored on the
 * corpus without a browser or a phone.
 */
import { readFileSync } from 'node:fs';

export const SR = 16000;

export function readWav(path: string): Float32Array {
  const b = readFileSync(path);
  let p = 12;
  let rate = 0;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4);
    const size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') rate = b.readUInt32LE(p + 12);
    if (id === 'data') {
      if (rate !== SR) throw new Error(`${path}: ${rate} Hz`);
      const n = size / 2;
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = b.readInt16LE(p + 8 + i * 2) / 32768;
      return out;
    }
    p += 8 + size + (size % 2);
  }
  throw new Error(`${path}: no data`);
}

export function wavBytes(x: Float32Array, rate = SR): Buffer {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i]!)) * 32767), 44 + i * 2);
  return b;
}

export function rmsDb(x: Float32Array): number {
  let s = 0;
  for (const v of x) s += v * v;
  return 10 * Math.log10(s / x.length + 1e-20);
}

export interface Mix {
  /** Background name and its RMS, dBFS. */
  bg: string;
  bgDb: number;
  /** Learner clip, or null — background only. */
  voice: string | null;
  voiceAtMs: number;
  /** Voice edges in the mix, ms (null when no voice). */
  voiceFrom: number | null;
  voiceTo: number | null;
  samples: Float32Array;
  /** The `PRE_MS` before «record»: the same background (and maybe the learner muttering), heard between takes. */
  pre: Float32Array;
}

export const PRE_MS = 6000;

/** The learner's voice sits at −20 dBFS RMS — close to a phone or a headset. */
export const VOICE_DB = -20;
/** The quiet room under every background, dBFS RMS. */
export const ROOM_FLOOR_DB = -62;

export function mix(
  bg: { name: string; x: Float32Array },
  bgDb: number,
  voice: { name: string; x: Float32Array; startMs: number; endMs: number } | null,
  voiceAtMs: number,
  lengthMs: number,
  mutter: Float32Array | null = null,
): Mix {
  const pn = Math.round((PRE_MS / 1000) * SR);
  const n = pn + Math.round((lengthMs / 1000) * SR);
  const out = new Float32Array(n);
  const g = 10 ** ((bgDb - rmsDb(bg.x)) / 20);
  // The take starts at the background's sample 0; what came before is the end of its loop.
  const L = bg.x.length;
  for (let i = 0; i < n; i++) out[i] = (bg.x[(((i - pn) % L) + L) % L] ?? 0) * g;
  if (mutter !== null) {
    // The learner says the frame to themselves 2 s before «record», as loud as in the take.
    const gm = 10 ** ((VOICE_DB - rmsDb(mutter)) / 20);
    const at = pn - 4 * SR;
    for (let i = 0; i < mutter.length && at + i < pn; i++) out[at + i]! += mutter[i]! * gm;
  }
  // Every room has a floor: white-ish noise at ROOM_FLOOR_DB (a synthetic background's pauses are digital silence).
  const floor = 10 ** (ROOM_FLOOR_DB / 20) * Math.sqrt(3);
  let seed = 12345;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    out[i]! += ((seed / 0x7fffffff) * 2 - 1) * floor;
  }
  if (voice !== null) {
    const gv = 10 ** ((VOICE_DB - rmsDb(voice.x)) / 20);
    const at = pn + Math.round((voiceAtMs / 1000) * SR);
    for (let i = 0; i < voice.x.length && at + i < n; i++) out[at + i]! += voice.x[i]! * gv;
  }
  return {
    bg: bg.name,
    bgDb,
    voice: voice?.name ?? null,
    voiceAtMs,
    voiceFrom: voice ? voiceAtMs + voice.startMs : null,
    voiceTo: voice ? voiceAtMs + voice.endMs : null,
    samples: out.subarray(pn),
    pre: out.subarray(0, pn),
  };
}

// ── FFT ────────────────────────────────────────────────────────────────────

export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(a * k), wi = Math.sin(a * k);
        const xr = re[i + k + len / 2]! * wr - im[i + k + len / 2]! * wi;
        const xi = re[i + k + len / 2]! * wi + im[i + k + len / 2]! * wr;
        re[i + k + len / 2] = re[i + k]! - xr; im[i + k + len / 2] = im[i + k]! - xi;
        re[i + k]! += xr; im[i + k]! += xi;
      }
  }
}

// ── Web meter: AnalyserNode(fftSize 256, −70…−25 dB, smoothing 0.6) at 48 kHz, 18 bands over the
//    lower half of the bins, the auto-stop reads their maximum (browser-recorder.ts `bandsOf`). ──

/** 16 kHz → 48 kHz by linear interpolation: the meter only needs levels, not a clean spectrum. */
export function up3(x: Float32Array): Float32Array {
  const y = new Float32Array(x.length * 3);
  for (let i = 0; i < x.length; i++) {
    const a = x[i]!, b = x[i + 1] ?? a;
    y[i * 3] = a; y[i * 3 + 1] = a + (b - a) / 3; y[i * 3 + 2] = a + (2 * (b - a)) / 3;
  }
  return y;
}

export function webMeter(x16: Float32Array, pollMs: number): number[] {
  const x = up3(x16);
  const N = 256, rate = 48000, MIN = -70, MAX = -25, TAU = 0.6, BANDS = 18;
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / N) + 0.08 * Math.cos((4 * Math.PI * i) / N);
  const smooth = new Float64Array(N / 2);
  const out: number[] = [];
  for (let t = pollMs; ; t += pollMs) {
    const end = Math.round((t / 1000) * rate);
    if (end > x.length) break;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[end - N + i] ?? 0) * win[i]!;
    fft(re, im);
    const bytes = new Uint8Array(N / 2);
    for (let k = 0; k < N / 2; k++) {
      const mag = Math.hypot(re[k]!, im[k]!) / N;
      smooth[k] = TAU * smooth[k]! + (1 - TAU) * mag;
      const db = 20 * Math.log10(smooth[k]! + 1e-20);
      bytes[k] = Math.max(0, Math.min(255, Math.floor((255 / (MAX - MIN)) * (db - MIN))));
    }
    const usable = Math.max(BANDS, Math.floor((N / 2) * 0.5));
    const per = usable / BANDS;
    let best = 0;
    for (let b = 0; b < BANDS; b++) {
      const from = Math.floor(b * per), to = Math.max(from + 1, Math.floor((b + 1) * per));
      let s = 0;
      for (let i = from; i < to; i++) s += bytes[i]!;
      best = Math.max(best, Math.min(1, s / (to - from) / 255));
    }
    out.push(best);
  }
  return out;
}

// ── Android meter: MediaRecorder.getMaxAmplitude every 90 ms → 0..1 over −50…−10 dBFS; the first
//    reading is 0 and the recording fades in over its first second (1.8-124, phone check 07.12). ──

export function androidMeter(x: Float32Array, pollMs: number, fadeIn = true): number[] {
  const out: number[] = [];
  let from = 0;
  for (let t = pollMs, k = 0; ; t += pollMs, k++) {
    const end = Math.round((t / 1000) * SR);
    if (end > x.length) break;
    let peak = 0;
    for (let i = from; i < end; i++) {
      const s = i / SR;
      const g = fadeIn && s < 1 ? 10 ** ((-14 * (1 - s)) / 20) : 1;
      peak = Math.max(peak, Math.abs(x[i]!) * g);
    }
    from = end;
    if (k === 0 || peak <= 0) { out.push(0); continue; }
    const db = 20 * Math.log10(peak);
    out.push(Math.min(1, Math.max(0, (db + 50) / 40)));
  }
  return out;
}
