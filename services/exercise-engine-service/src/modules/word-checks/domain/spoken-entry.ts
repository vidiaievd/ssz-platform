import { spokenText, wordsOf } from '@ssz/shared-kernel/text';

/** What a learner says of a dictionary entry: all of it, or one word of an expression. */
export type SpokenEntry =
  | { kind: 'said'; text: string }
  /** Nothing of the entry is said aloud («...»). */
  | { kind: 'nothing_to_say' }
  /** The word asked for is not one of the entry's. */
  | { kind: 'not_in_entry' };

/**
 * The text a take of the entry is heard against (plan 106, К3): the entry with its gaps, brackets
 * and variants off — the kernel's `spokenText`, the same the card says — or, for the trainer of an
 * expression, the one word of it the learner practises. Pure.
 */
export function spokenEntry(entry: string, word: string | null): SpokenEntry {
  const text = spokenText(entry);
  if (text === '') return { kind: 'nothing_to_say' };
  if (word === null) return { kind: 'said', text };
  const asked = wordsOf(word);
  if (asked.length !== 1 || !wordsOf(text).includes(asked[0]!)) return { kind: 'not_in_entry' };
  return { kind: 'said', text: asked[0]! };
}
