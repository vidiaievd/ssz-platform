import type { SpeechResult } from './speech-result.js';
import { readWav } from './wav.js';

/*
 * A learner's take without the silence around the voice (plan 95, step 13a).
 *
 * A word said into the trainer is ~0.6 s of voice in a take of 1.5–4 s: the learner presses
 * «stop» late, and the press itself leaves a click. Azure is paid by the second and loses the
 * word in a long take («word not found»). The take is cut to the voice before it is sent, and
 * every time Azure answers is moved back by what was cut from the front — the client draws the
 * take from media's peaks of the whole recording.
 *
 * Not media-service's `trimSilence` (a share of the sample peak): that one is for synthesized
 * clips, whose silence is digital zero. A phone take has room noise, often within 50 dB of the
 * voice, so a level over the take's own noise is used instead — the same 20 ms frames and floor
 * as the audibility check (`recording-level.ts`).
 */

const FRAME_MS = 20;
/** Digital silence has no level; it counts as this. */
const SILENCE_DB = -96;

/** A frame is voice when it stands this share of the take's contrast over its floor… */
export const TRIM_ABOVE_FLOOR = 0.35;
/** …and never less than this over it: noise wavers by a few dB and is not a voice. */
export const TRIM_MIN_ABOVE_FLOOR_DB = 8;
/** Voice is a run of loud frames this long; shorter — a click (the «stop» press), not speech. */
export const TRIM_MIN_RUN_MS = 60;
/** Kept before the voice, so a soft onset (*s*, *f*, *h*) is not cut. */
export const TRIM_LEAD_MS = 150;
/** Kept after it: a final stop's closure and burst (*takk*) sit up to ~200 ms after the vowel. */
export const TRIM_TAIL_MS = 250;
/** Less voice than this is no word at all: the take is not sent (`no_speech`). */
export const MIN_SPEECH_MS = 200;

export interface TrimmedTake {
  /** The take cut to its voice and margins, as a 16-bit PCM WAV. */
  wav: Uint8Array;
  /** Cut from the front, ms — what Azure's times are moved back by. */
  leadMs: number;
  /** From the first to the last run of voice, margins left out; 0 — no voice found. */
  speechMs: number;
}

/**
 * The take cut to its voice; null when it cannot be judged (not 16-bit PCM, shorter than a few
 * frames) — then it is sent as it is. No voice found → `speechMs` 0 and the take untouched.
 */
export function trimTake(data: Uint8Array): TrimmedTake | null {
  const wav = readWav(data);
  if (!wav || wav.format !== 1 || wav.bitsPerSample !== 16 || wav.channels < 1) return null;
  const frameBytes = wav.channels * 2;
  const totalFrames = Math.floor(wav.samples.byteLength / frameBytes);
  const perWindow = Math.round((wav.sampleRate * FRAME_MS) / 1000);
  const windows = perWindow === 0 ? 0 : Math.floor(totalFrames / perWindow);
  const runWindows = Math.max(1, Math.ceil(TRIM_MIN_RUN_MS / FRAME_MS));
  if (windows < runWindows) return null;

  const view = new DataView(wav.samples.buffer, wav.samples.byteOffset, wav.samples.byteLength);
  const levels: number[] = [];
  for (let w = 0; w < windows; w++) {
    let sum = 0;
    const from = w * perWindow * wav.channels;
    const to = from + perWindow * wav.channels;
    for (let i = from; i < to; i++) {
      const sample = view.getInt16(i * 2, true);
      sum += sample * sample;
    }
    levels.push(dbfs(Math.sqrt(sum / (perWindow * wav.channels))));
  }
  const sorted = [...levels].sort((a, b) => a - b);
  const floorDb = sorted[Math.floor(0.1 * (sorted.length - 1))]!;
  const speechDb = sorted[Math.floor(0.95 * (sorted.length - 1))]!;
  const threshold = floorDb + Math.max(TRIM_MIN_ABOVE_FLOOR_DB, TRIM_ABOVE_FLOOR * (speechDb - floorDb));

  // The first and the last window of a run of loud windows at least `runWindows` long.
  let first = -1;
  let last = -1;
  let run = 0;
  for (let w = 0; w < windows; w++) {
    run = levels[w]! > threshold ? run + 1 : 0;
    if (run >= runWindows) {
      if (first < 0) first = w - run + 1;
      last = w;
    }
  }
  if (first < 0) return { wav: data, leadMs: 0, speechMs: 0 };

  const lead = Math.round((wav.sampleRate * TRIM_LEAD_MS) / 1000);
  const tail = Math.round((wav.sampleRate * TRIM_TAIL_MS) / 1000);
  const fromFrame = Math.max(0, first * perWindow - lead);
  const toFrame = Math.min(totalFrames, (last + 1) * perWindow + tail);
  return {
    wav: buildWav(wav.samples.subarray(fromFrame * frameBytes, toFrame * frameBytes), wav.sampleRate, wav.channels),
    leadMs: Math.round((fromFrame / wav.sampleRate) * 1000),
    speechMs: Math.round((((last + 1 - first) * perWindow) / wav.sampleRate) * 1000),
  };
}

/** Azure's times on a trimmed take, moved back onto the whole recording. */
export function shiftSpeechResult(result: SpeechResult, byMs: number): SpeechResult {
  if (byMs === 0) return result;
  return {
    ...result,
    words: result.words.map((w) => ({ ...w, startMs: w.startMs + byMs, endMs: w.endMs + byMs })),
    pronunciation: result.pronunciation
      ? {
          ...result.pronunciation,
          words: result.pronunciation.words.map((w) => ({
            ...w,
            phonemes: w.phonemes.map((p) => ({ ...p, startMs: p.startMs + byMs })),
          })),
        }
      : null,
  };
}

function buildWav(samples: Uint8Array, sampleRate: number, channels: number): Uint8Array {
  const blockAlign = channels * 2;
  const out = new Uint8Array(44 + samples.byteLength);
  const view = new DataView(out.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) out[offset + i] = value.charCodeAt(i);
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.byteLength, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.byteLength, true);
  out.set(samples, 44);
  return out;
}

function dbfs(rms: number): number {
  return rms < 1 ? SILENCE_DB : Math.max(SILENCE_DB, 20 * Math.log10(rms / 32768));
}
