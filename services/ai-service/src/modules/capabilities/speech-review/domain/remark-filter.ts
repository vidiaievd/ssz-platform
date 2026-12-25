import { wordKey, type ComparedWord } from './compare-hearings.js';

/*
 * Which of the model's remarks on a transcript may be shown (plan 104, §7 rule 1). The prompt asks
 * for the same, and asking is not enough: told of a likely mishearing, the model wrote «probably a
 * recognition error» and remarked on it all the same (§1.3). So this is what holds the rule.
 */

/** Why a remark is thrown away; `kept` with the words it stands on. */
export type RemarkRuling =
  | { kind: 'kept'; fragment: string }
  /** Quotes something the transcript does not have. */
  | { kind: 'not_in_answer' }
  /** Touches a word the two recognizers heard differently. */
  | { kind: 'contested' }
  /** The correction sounds the same: a spelling is the recognizer's, not something the learner said. */
  | { kind: 'sounds_the_same' }
  /** Offers no correction: in practice, words the recognizers misheard alike, called meaningless. */
  | { kind: 'no_correction' };

/** Words a listener cannot tell apart, under one of them. The recognizer picks the spelling, not the learner. */
const HOMOPHONES: Readonly<Record<string, ReadonlyMap<string, string>>> = {
  nb: new Map([
    ['og', 'å'],
    ['vær', 'hver'],
    ['vært', 'hvert'],
    ['verdt', 'hvert'],
  ]),
};

/** Endings spelled in more than one way and said in one: the recognizer writes *relations*, the language *relasjons*. */
const SPELLINGS: Readonly<Record<string, ReadonlyArray<readonly [RegExp, string]>>> = {
  nb: [[/s?[st]ion/g, 'sjon']],
};

/**
 * Rules on one remark. `fragment` is the model's quotation, `suggestion` its replacement. Kept only
 * if the quotation stands somewhere in the answer on words both recognizers heard — and, where the
 * suggestion adds a word at its edge, if the word it would stand beside was heard by both too: a
 * «missing» *på* next to a stretch heard differently may well be in that stretch.
 */
export function ruleOnRemark(
  remark: { fragment: string; suggestion: string | null },
  words: readonly ComparedWord[],
  language: string,
): RemarkRuling {
  if (/[{|}]/.test(remark.fragment)) return { kind: 'contested' };
  const quoted = keysOf(remark.fragment);
  if (quoted.length === 0) return { kind: 'not_in_answer' };
  const suggested = keysOf(remark.suggestion ?? '');
  if (suggested.length === 0) return { kind: 'no_correction' };
  if (soundOf(suggested, language) === soundOf(quoted, language)) return { kind: 'sounds_the_same' };

  const keys = words.map((w) => wordKey(w.text));
  const adds = suggested.length > quoted.length;
  const before = adds && quoted.every((key, i) => key === suggested.at(i - quoted.length));
  const after = adds && quoted.every((key, i) => key === suggested[i]);

  let found = false;
  for (let from = 0; from + quoted.length <= keys.length; from++) {
    if (!quoted.every((key, i) => key === keys[from + i])) continue;
    found = true;
    const to = from + quoted.length;
    const stood = words.slice(before ? Math.max(0, from - 1) : from, after ? to + 1 : to);
    if (stood.every((w) => w.agreed)) {
      return { kind: 'kept', fragment: words.slice(from, to).map((w) => w.text).join(' ') };
    }
  }
  return { kind: found ? 'contested' : 'not_in_answer' };
}

const keysOf = (text: string): string[] => text.split(/\s+/).map(wordKey).filter((key) => key !== '');

/** Words run together: a compound written apart is the recognizer's too. */
function soundOf(keys: readonly string[], language: string): string {
  const alike = HOMOPHONES[language];
  const joined = keys.map((key) => alike?.get(key) ?? key).join('');
  return (SPELLINGS[language] ?? []).reduce((sound, [spelled, said]) => sound.replace(spelled, said), joined);
}
