import type { LexiconVariant } from '../../domain/align-word.js';
import { correctNbTranscription } from '../../domain/lexicon-corrections.js';

/** A known fault of the source fixed as a row is read: (word as written, transcription) → transcription. */
export type TranscriptionCorrection = (wordform: string, nofabet: string) => string;

/**
 * The lexicon behind each course language: NB Uttale østnorsk for Bokmål (plan 88 Q1), with the
 * *tj* of *tjene* / *tjue* read as `KJ` (plan 99, §7.1 item 1).
 */
export const LEXICON_OF_LANGUAGE: Readonly<
  Record<string, { dialect: string; source: string; correct?: TranscriptionCorrection }>
> = {
  nb: { dialect: 'e', source: 'nb_uttale', correct: correctNbTranscription },
};

export interface LexiconRow {
  wordKey: string;
  wordform: string;
  nofabet: string;
  pos: string;
  feats: string;
}

/** The distinct lowercase keys to look up; empty and repeated words dropped. */
export function lookupKeys(words: readonly string[]): string[] {
  return [...new Set(words.map((w) => w.toLowerCase()).filter((w) => w.length > 0))];
}

/**
 * Rows grouped by word, in the order read, each transcription through `correct` when the lexicon
 * has one. Empty features stay absent: they agree with any.
 */
export function variantsByWord(rows: readonly LexiconRow[], correct?: TranscriptionCorrection): Map<string, LexiconVariant[]> {
  const out = new Map<string, LexiconVariant[]>();
  for (const row of rows) {
    const nofabet = correct ? correct(row.wordform, row.nofabet) : row.nofabet;
    const variant: LexiconVariant = { nofabet, pos: row.pos };
    if (row.feats) variant.feats = row.feats;
    variant.wordform = row.wordform;
    const list = out.get(row.wordKey);
    if (list) list.push(variant);
    else out.set(row.wordKey, [variant]);
  }
  return out;
}
