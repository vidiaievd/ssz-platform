import { wordsOf } from '@ssz/shared-kernel/text';

/** Below this Azure's score of a word reads as unclear — the result screens' `UNCLEAR_BELOW`. */
export const UNCLEAR_BELOW = 60;

/**
 * A token with no letter in it — `10`, `000` of «10 000», `1990`, `12.5` — is a number: reading it is
 * its own skill, not a sound to train, and no word reference is made of one (plan 91, 1.8-105).
 */
export function isNumberToken(word: string): boolean {
  return !/\p{L}/u.test(word);
}

/** A passage of the exercise with its words as ai-service's review names them. */
export interface TrainerPassage {
  itemId: string;
  text: string;
  /** Every lexical word, in order, repeats included. */
  words: ReadonlyArray<{ text: string; functionWord: boolean }>;
}

/** One word the trainer offers (plan 95, step 4). */
export interface TrainerWord {
  itemId: string;
  /** Lower case, as the review names it. */
  word: string;
  /** Its places among the passage's lexical words, 0-based. */
  positions: number[];
  /** The last review of this exercise found it unclear or remarked on its sound. */
  weak: boolean;
}

/** A word of a reviewed prompt as the review keeps it: Azure's lexical form and its score. */
export interface ReviewedWord {
  text: string;
  accuracy: number;
  error: 'none' | 'mispronunciation' | 'omission' | 'insertion';
}

/**
 * The words of one prompt the last review found weak: what the result screen shows as unclear
 * (a mispronunciation, or a word said below `UNCLEAR_BELOW`) and the words a sound remark points
 * at (`wordIndex` into the same list). An omission is a reading slip, not a sound — left out. Pure.
 */
export function weakWordsOf(words: readonly ReviewedWord[], remarkedIndexes: readonly number[]): Set<string> {
  const weak = new Set<string>();
  words.forEach((w) => {
    if (w.error === 'mispronunciation' || (w.error === 'none' && w.accuracy < UNCLEAR_BELOW)) {
      weak.add(w.text.toLowerCase());
    }
  });
  for (const i of remarkedIndexes) {
    const w = words[i];
    if (w && w.error !== 'omission' && w.error !== 'insertion') weak.add(w.text.toLowerCase());
  }
  return weak;
}

/**
 * The trainer's words (plan 95 Q1 = A, Q2 = A): every distinct word of each passage, function
 * words left out unless the last review found them weak; weak ones first, then the rest — each
 * group in the exercise's order. Numbers are never offered (`isNumberToken`). A word is offered only when it is a word of the passage as the
 * engine splits it too (`wordsOf`), since its try goes through `sentence-checks`. Pure.
 */
export function trainerWords(
  passages: readonly TrainerPassage[],
  weakByItem: ReadonlyMap<string, ReadonlySet<string>>,
): TrainerWord[] {
  const all: TrainerWord[] = [];
  for (const passage of passages) {
    const engineWords = new Set(wordsOf(passage.text));
    const weak = weakByItem.get(passage.itemId) ?? new Set<string>();
    const byWord = new Map<string, TrainerWord>();
    passage.words.forEach((w, position) => {
      const word = w.text.toLowerCase();
      const isWeak = weak.has(word);
      if (!engineWords.has(word) || isNumberToken(word)) return;
      const seen = byWord.get(word);
      if (seen) {
        seen.positions.push(position);
        return;
      }
      if (w.functionWord && !isWeak) return;
      const entry = { itemId: passage.itemId, word, positions: [position], weak: isWeak };
      byWord.set(word, entry);
      all.push(entry);
    });
  }
  return [...all.filter((w) => w.weak), ...all.filter((w) => !w.weak)];
}

/** The word is one word of the passage, as the engine splits it, and not a number — what a reference may be made of. */
export function isPassageWord(word: string, passage: string): boolean {
  const asked = wordsOf(word);
  return asked.length === 1 && !isNumberToken(asked[0]!) && wordsOf(passage).includes(asked[0]!);
}
