import type { Result } from '../../kernel/result.js';

// The two neighbours the pronunciation trainer asks (plan 95, step 4): ai-service for the words
// of a passage, media-service for the reference of one word.

export const PASSAGE_WORDS = Symbol('IPassageWords');
export const WORD_REFERENCES = Symbol('IWordReferences');

/** A word of a passage as ai-service's review names it (`internal/pronunciation/passage-words`). */
export interface PassageWord {
  /** Lower case, punctuation off. */
  text: string;
  /** A function word here — its full and reduced form are both right (plan 88 §0.8 (5)). */
  functionWord: boolean;
}

/** One sound of a reference, ms from the start of the stored clip. */
export interface ReferenceSound {
  /** IPA; empty where the word's readings differ in it. */
  symbol: string;
  startMs: number;
  durationMs: number;
  /** The syllable of the word the sound is in, 0-based; absent from a clip kept before plan 91, Ф4. */
  syllable?: number;
  /** The sound's card (`nb:kj`) when the sound is of a family. */
  atomRef?: string;
}

/**
 * media-service's answer for a word (`internal/media/pronunciation/word-reference`):
 * - `ok` — the platform's WAV asset, its length, 100-point waveform and sounds;
 * - `rejected` — synthesized and not kept (`tone_mismatch`, `not_heard`, …);
 * - `refused` — nothing to synthesize (`not_in_lexicon`, `tone_ambiguous`, `not_a_word`,
 *   `language_not_supported`).
 */
export type WordReferenceAnswer =
  | {
      status: 'ok';
      assetId: string;
      voice: string;
      durationMs: number;
      peaks: number[];
      sounds: ReferenceSound[] | null;
      tone: 1 | 2 | null;
    }
  | { status: 'rejected' | 'refused'; reason: string; tone: 1 | 2 | null };

export class TrainerNeighbourError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'TrainerNeighbourError';
  }
}

export interface IPassageWords {
  of(language: string, text: string): Promise<Result<PassageWord[], TrainerNeighbourError>>;
}

export interface IWordReferences {
  /** Made on the first ask for everyone, from the cache afterwards; an error is no answer about the word. */
  reference(language: string, word: string): Promise<Result<WordReferenceAnswer, TrainerNeighbourError>>;
}
