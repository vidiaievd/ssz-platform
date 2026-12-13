export const REFERENCE_SYNTHESIZER = Symbol('REFERENCE_SYNTHESIZER');

/** A span of a clip, in ms from its start. */
export interface ClipSpan {
  startMs: number;
  endMs: number;
}

/** One voice the synthesizer tried, and why its clip was or was not kept. */
export interface ReferenceTry {
  voice: string;
  /** `kept`, `not_heard`, `not_aligned`, `not_measured`, `tone_unsure`, `tone_mismatch`. */
  outcome: string;
  accuracy: number | null;
  measure: { onset: number; post: number; score: number; tone: 1 | 2 | null } | null;
  /** The voice's range in the carrier, semitones (plan 88, step 9.5); absent on clips kept before it. */
  frameRange?: number | null;
}

/** A clip whose toneme agreed with the lexicon. */
export interface ReferenceClipAudio {
  /** WAV, PCM 16-bit, 16 kHz, mono. */
  wav: Buffer;
  audioMs: number;
  voice: string;
  /** The carrier sentence the word was spoken in. */
  sentence: string;
  word: ClipSpan;
  /** Null when the word carries no toneme. */
  stressedVowel: ClipSpan | null;
}

/**
 * - `ok` — a clip whose toneme agrees with the lexicon (`tone` null: none to agree on);
 * - `rejected` — every voice was tried, none agreed;
 * - `refused` — nothing was synthesized: `not_a_word`, `language_not_supported`, `not_in_lexicon`,
 *   `tone_ambiguous`, `not_available`.
 */
export type ReferenceSynthesis =
  | { status: 'ok'; clip: ReferenceClipAudio; tone: 1 | 2 | null; tries: ReferenceTry[] }
  | { status: 'rejected'; tone: 1 | 2 | null; tries: ReferenceTry[] }
  | { status: 'refused'; reason: string };

/** One sound of a word clip, timed by Azure and named by the lexicon (plan 95, step 1). */
export interface WordAloneSound {
  /** IPA; empty where the word's readings differ in the sound. */
  symbol: string;
  /** ms from the start of the WAV as synthesized — before any trim. */
  startMs: number;
  durationMs: number;
  /** The syllable of the word the sound is in, 0-based; absent from a clip made before plan 91, Ф4. */
  syllable?: number;
  /** The sound's card (`nb:kj`) when the sound is of a family. */
  atomRef?: string;
}

/** The F0 measure a toneme was checked by. */
export interface TonemeMeasure {
  onset: number;
  post: number;
  score: number;
  tone: 1 | 2 | null;
}

/** A word spoken alone by a named voice and heard back (plan 86, step 4z.2). */
export interface WordAloneAudio {
  /** WAV, PCM 16-bit, 16 kHz, mono. */
  wav: Buffer;
  audioMs: number;
  voice: string;
  /** Azure's 0–100 score of the word, heard back. */
  accuracy: number;
  /** Null when the sounds could not be named (not in the lexicon, counts differ). */
  sounds: WordAloneSound[] | null;
  /** The lexicon's toneme; null when the word carries none or it was not read. */
  tone: 1 | 2 | null;
  /** Set when the toneme was checked (`checkTone`). */
  measure: TonemeMeasure | null;
}

/**
 * - `ok` — heard back as the word asked for (and, with `checkTone`, saying the lexicon's toneme);
 * - `rejected` — `reason` `not_heard` (another word, or too poorly); with `checkTone` also
 *   `not_aligned`, `not_measured`, `tone_unsure`, `tone_mismatch`;
 * - `refused` — nothing was synthesized: `not_a_word`, `not_available` (switched off, or the voice
 *   is not one the bound model has); with `checkTone` also `language_not_supported`,
 *   `not_in_lexicon`, `tone_ambiguous`.
 */
export type WordAloneSynthesis =
  | { status: 'ok'; clip: WordAloneAudio }
  | {
      status: 'rejected';
      reason: string;
      voice: string;
      accuracy: number | null;
      tone: 1 | 2 | null;
      measure: TonemeMeasure | null;
    }
  | { status: 'refused'; reason: string };

/**
 * The second synthesizer (plan 88, step 6b.3, Q10): a reference word spoken by a cloud voice and
 * self-checked for its toneme — ai-service's, since the provider key lives only there. Unlike
 * `ISpeechSynthesizer` it answers what the check found, not only the bytes.
 */
export interface IReferenceSynthesizer {
  /** Name recorded in a clip asset's metadata. */
  readonly provider: string;

  /** Throws when the synthesizer cannot answer (down, timed out, a model or its check failed). */
  reference(word: string, lang: string): Promise<ReferenceSynthesis>;

  /**
   * The word alone, by the voice asked for — a `minimal_pairs` clip of a contrast whose kernel
   * family lists that voice in `checkedVoices` (plan 86, step 4z.3), or with `checkTone` a
   * pronunciation-trainer reference whose toneme must agree with the lexicon (plan 95 Q4).
   * Throws like `reference`.
   */
  wordAlone(word: string, lang: string, voice: string, options?: { checkTone?: boolean }): Promise<WordAloneSynthesis>;
}
