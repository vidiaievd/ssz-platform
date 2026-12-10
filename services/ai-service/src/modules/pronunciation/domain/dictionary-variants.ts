import { tonemeOfVariants, type LexiconVariant } from './align-word.js';

/**
 * The variants a dictionary word said on its own is checked against — a reference clip, a word
 * clip, a toneme take of a drill word — where no tagger tells which reading is meant (plan 91,
 * 1.8-146, 1.8-150). The lexicon lists names and abbreviations spelt like the word beside it, and
 * any variant the sounds fit is taken:
 * - an abbreviation (the whole form in capitals, two letters or more: `BI`, `ID`, `OL`) is dropped
 *   when the word has any other row — a clip read letter by letter («be-i») is not the word;
 * - a name (a capitalised form: `Kinn`, `Fin`) is dropped when the word has lowercase rows that
 *   agree with the names in toneme — its other sound (*Kinn* [k] beside *kinn* [ç], *Fin* short
 *   beside *fin* long) would leave that sound of the word unnamed. A name whose toneme differs
 *   (*Anna* 1 beside the pronoun *anna* 2) stays: the word comes lowercased, which of the two is
 *   meant is unknown, and it stays `tone_ambiguous`. A name without a toneme (stressed last: *Andre*
 *   ɑn.'dreː beside *andre* "ɑn.drə) is dropped too (1.8-152): it does not compete for the toneme,
 *   and counting as many sounds as the word it hid the word's toneme from the reference check.
 * A row without a form (an older read) counts as lowercase. Pure.
 */
export function dictionaryVariants(variants: readonly LexiconVariant[]): LexiconVariant[] {
  const abbreviations = variants.filter(isAbbreviation);
  const rest = abbreviations.length < variants.length ? variants.filter((v) => !isAbbreviation(v)) : [...variants];
  const names = rest.filter(isName);
  const lowercase = rest.filter((v) => !isName(v));
  if (names.length === 0 || lowercase.length === 0) return rest;
  const namesTone = tonemeOfVariants(names);
  return namesTone === null || namesTone === tonemeOfVariants(lowercase) ? lowercase : rest;
}

function isAbbreviation(v: LexiconVariant): boolean {
  const form = v.wordform ?? '';
  return [...form].filter((c) => /\p{L}/u.test(c)).length >= 2 && form === form.toUpperCase() && form !== form.toLowerCase();
}

function isName(v: LexiconVariant): boolean {
  const first = (v.wordform ?? '').charAt(0);
  return first !== first.toLowerCase() && !isAbbreviation(v);
}
