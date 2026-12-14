/*
 * The Ф8 scenarios: every background at five levels, alone and under three learner frames (session
 * timing) and three learner words (trainer timing), the voice entering at 1.5 s.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { mix, readWav, type Mix } from './audio.mts';

/** The corpus and its outputs live beside the plan's other research (outside git). */
export const ROOT = '/home/dmytro/Documents/my-project/ssz-platform-web/docs/plan/91-pronunciation-drafts/research/f8';

/** Background RMS, dBFS; the voice is at −20 — so SNR 35, 25, 18, 12, 7 dB. */
export const LEVELS = [-55, -45, -38, -32, -27];
export const VOICE_AT_MS = 1500;
export const EARLY_AT_MS = 500;

export type Kind = 'frame' | 'word';

export interface Scenario extends Mix {
  kind: Kind;
  id: string;
}

const edges = JSON.parse(readFileSync(join(ROOT, 'voice.json'), 'utf8')) as Record<
  string,
  { startMs: number; endMs: number }
>;

export const BACKGROUNDS = readdirSync(join(ROOT, 'bg'))
  .filter((f) => f.endsWith('.wav'))
  .map((f) => f.slice(0, -4))
  .sort();

const VOICES: Record<Kind, string[]> = {
  frame: ['frame_finn_tante', 'frame_pernille_kjole', 'frame_iselin_bøker'],
  word: ['word_finn_kino', 'word_pernille_sju', 'word_iselin_hjem'],
};

export const LENGTH_MS: Record<Kind, number> = { frame: 16000, word: 11000 };

export function* scenarios(only?: { bg?: string[]; levels?: number[] }): Generator<Scenario> {
  for (const name of BACKGROUNDS) {
    if (only?.bg && !only.bg.includes(name)) continue;
    const bg = { name, x: readWav(join(ROOT, 'bg', `${name}.wav`)) };
    for (const level of only?.levels ?? LEVELS)
      for (const kind of ['frame', 'word'] as const) {
        yield { ...mix(bg, level, null, 0, LENGTH_MS[kind]), kind, id: `${name}@${level}/${kind}/none` };
        for (const v of VOICES[kind]) {
          const voice = { name: v, x: readWav(join(ROOT, 'voice', `${v}.wav`)), ...edges[v]! };
          yield { ...mix(bg, level, voice, VOICE_AT_MS, LENGTH_MS[kind]), kind, id: `${name}@${level}/${kind}/${v}` };
        }
        // A learner who speaks at once: the voice 0.5 s after «record».
        const e = VOICES[kind][0]!;
        const early = { name: e, x: readWav(join(ROOT, 'voice', `${e}.wav`)), ...edges[e]! };
        yield { ...mix(bg, level, early, EARLY_AT_MS, LENGTH_MS[kind]), kind, id: `${name}@${level}/${kind}/${e}@early` };
        // A learner who said the frame to themselves before «record»: the take's voice must still be heard.
        const m = VOICES[kind][1]!;
        const mv = { name: m, x: readWav(join(ROOT, 'voice', `${m}.wav`)), ...edges[m]! };
        yield {
          ...mix(bg, level, mv, VOICE_AT_MS, LENGTH_MS[kind], readWav(join(ROOT, 'voice', 'frame_finn_hus.wav'))),
          kind,
          id: `${name}@${level}/${kind}/${m}@mutter`,
        };
      }
  }
}

export type Outcome =
  | 'ok' // background only → silent; voice → stopped after it, in time
  | 'sent' // background only, but sent: an attempt spent on nothing
  | 'missed' // voice thrown away as silence
  | 'cut' // stopped before the voice ended
  | 'late'; // stopped later than the wait after the voice + 1 s (a background held it open)

export function judge(s: Scenario, verdict: 'stop' | 'silent', atMs: number, silenceAfterMs: number): Outcome {
  if (s.voiceTo === null) return verdict === 'silent' ? 'ok' : 'sent';
  if (verdict === 'silent') return 'missed';
  if (atMs < s.voiceTo - 100) return 'cut';
  if (atMs > s.voiceTo + silenceAfterMs + 1000) return 'late';
  return 'ok';
}
