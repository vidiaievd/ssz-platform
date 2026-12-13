import type { TonemeMeasure } from '../../../pronunciation/domain/toneme-feature.js';

/**
 * One sound of the clip as Azure timed it and the lexicon named it (plan 95, step 1) — what the
 * trainer draws over the reference's wave. `symbol` is the IPA, empty where the word's readings
 * differ in the sound (as `AiFeedbackPhoneme.symbol`). Times are ms from the start of the WAV as
 * synthesized: whoever trims the silence shifts them.
 */
export interface WordClipSound {
  symbol: string;
  startMs: number;
  durationMs: number;
  /** The syllable of the word the sound is in, 0-based (plan 91, Ф4 / F3b). */
  syllable?: number;
  /** The sound's card, `nb:kj`, when the sound is of a family. */
  atomRef?: string;
}

/**
 * A word spoken alone by a named voice (plan 86, step 4z.2) — the clip of a `minimal_pairs` word
 * and the reference of the pronunciation trainer (plan 95): no carrier sentence. Which voice may
 * speak which contrast is the kernel pack's `checkedVoices`, measured and heard elsewhere (plan 86
 * §4z); here the clip is heard back, so a voice that said another word is not kept, and — when the
 * caller asks (`checkTone`, plan 95 Q4) — its toneme is measured against the lexicon's.
 */
export interface WordClip {
  /** PCM 16-bit, 16 kHz, mono — what the synthesizer answered. */
  audio: Uint8Array;
  audioMs: number;
  voice: string;
  /** Azure's 0–100 score of the word, heard back. */
  accuracy: number;
  /** The clip's sounds; null when they could not be named (not in the lexicon, counts differ, lexicon unread). */
  sounds: WordClipSound[] | null;
  /** The lexicon's toneme of the word; null when it carries none or the lexicon was not read. */
  tone: 1 | 2 | null;
  /** The F0 measure the toneme was checked by; null when it was not checked. */
  measure: TonemeMeasure | null;
}

/**
 * - `not_a_word` — empty, or more than one word;
 * - `not_available` — synthesis or its check is switched off, or the voice is not one the bound
 *   model has for the language;
 * - with `checkTone` only, decided before synthesis: `language_not_supported` (no sound
 *   inventory), `not_in_lexicon` (nothing to check the toneme against), `tone_ambiguous` (the
 *   variants differ in toneme — which one the voice says is chance).
 */
export type WordClipRefusal =
  'not_a_word' | 'not_available' | 'language_not_supported' | 'not_in_lexicon' | 'tone_ambiguous';

/**
 * Why a synthesized clip was not kept:
 * - `not_heard` — Azure did not hear the word, or heard it below `MIN_WORD_ACCURACY`;
 * - with `checkTone` and a word that carries a toneme: `not_aligned` (its sounds could not be
 *   named, or only by the other toneme's variants), `not_measured` (nothing voiced to read the
 *   toneme from), `tone_unsure` (between the bounds), `tone_mismatch` (the other toneme — Finn
 *   says a toneme-2 word alone as toneme 1 about once in four, plan 86 §4z).
 */
export type WordClipRejection = 'not_heard' | 'not_aligned' | 'not_measured' | 'tone_unsure' | 'tone_mismatch';

export type WordClipOutcome =
  | { status: 'ok'; clip: WordClip; aiCallIds: string[] }
  /** `accuracy` null when not heard at all; `measure` when the toneme was measured. */
  | {
      status: 'rejected';
      reason: WordClipRejection;
      voice: string;
      accuracy: number | null;
      tone: 1 | 2 | null;
      measure: TonemeMeasure | null;
      aiCallIds: string[];
    }
  | { status: 'refused'; reason: WordClipRefusal }
  /** A model, the lexicon or the pitch tracker did not answer; nothing is known about the clip. */
  | { status: 'failed'; errorCode: string; aiCallIds: string[] };
