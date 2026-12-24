import type { HeardWord } from '../../../providers/domain/speech-result.js';

/*
 * Two hearings of one live answer, word against word (plan 104, Р5).
 *
 * With no passage to check against, one recognizer cannot be told from the learner: NB-Whisper
 * wrote *jobbe* and *forespørsel* for a correctly read *jobbet* and *forespørsler*, sure of
 * itself, and the model corrected the learner for it. Two recognizers rarely mishear alike: on
 * the 27 phone takes of plan 104 (§1.3) 58 % of Whisper's words were right, 71 % of Azure's, and
 * 89 % of the words both heard. So a word is `agreed` or it is not, and nothing may be remarked
 * on one that is not.
 *
 * Pure: which recognizer is which, and what is done with a remark, is the caller's.
 */

/** Words further apart in time than this are two words that look alike, not one heard twice. */
export const SAME_WORD_WITHIN_MS = 500;
/** One recognizer writes a compound together, the other apart (*kulepunkter* / *kule punkter*): so many parts at most. */
const MAX_PARTS = 3;
/** Below this share of agreed words the speech counts as not made out. Working value (Р5), to be settled on the marked set. */
export const MADE_OUT_SHARE = 0.4;

/** One word of the answer, as the engine's advisory record keeps it. */
export interface ComparedWord {
  /** The second hearing's word; the first's where only it heard one. */
  text: string;
  agreed: boolean;
  /** What the other recognizer heard in its place; null on an agreed word and where it heard nothing. */
  other: string | null;
}

export interface HearingComparison {
  words: ComparedWord[];
  /**
   * The answer as a language model reads it: agreed words as they are, a stretch heard
   * differently as `{first | second}` — the form measured in plan 104, §1.3.
   */
  marked: string;
  /** Agreed words over the longer of the two hearings, 0–1; 0 when nothing was heard. */
  share: number;
}

interface Match {
  first: number;
  second: number;
  firstParts: number;
  secondParts: number;
}

/**
 * `first` — the plain recognizer's words, `second` — the more accurate one's, whose words stand
 * where the two differ. Both in the order heard, timed on the same recording.
 */
export function compareHearings(first: readonly HeardWord[], second: readonly HeardWord[]): HearingComparison {
  const words: ComparedWord[] = [];
  const marked: string[] = [];
  let agreed = 0;
  let onlyFirst = 0;
  let onlySecond = 0;
  let i = 0;
  let j = 0;

  const contest = (toFirst: number, toSecond: number) => {
    const a = first.slice(i, toFirst);
    const b = second.slice(j, toSecond);
    if (a.length === 0 && b.length === 0) return;
    onlyFirst += a.length;
    onlySecond += b.length;
    words.push(...contestedWords(a, b));
    marked.push(`{${textOf(a)} | ${textOf(b)}}`);
  };

  for (const m of matchesOf(first, second)) {
    contest(m.first, m.second);
    const a = first.slice(m.first, m.first + m.firstParts);
    const b = second.slice(m.second, m.second + m.secondParts);
    // The form written together: spelling apart is the recognizer's, not something the learner said.
    const text = textOf(a.length < b.length ? a : b);
    words.push({ text, agreed: true, other: null });
    marked.push(text);
    agreed += 1;
    i = m.first + m.firstParts;
    j = m.second + m.secondParts;
  }
  contest(first.length, second.length);

  const longer = agreed + Math.max(onlyFirst, onlySecond);
  return { words, marked: marked.join(' '), share: longer === 0 ? 0 : agreed / longer };
}

/**
 * The most words the two hearings share, in order; of equal ways, the one closest in time — an
 * *og* belongs to the *og* beside it, not to the next one.
 */
function matchesOf(first: readonly HeardWord[], second: readonly HeardWord[]): Match[] {
  const a = first.map((w) => wordKey(w.text));
  const b = second.map((w) => wordKey(w.text));
  const n = a.length;
  const m = b.length;
  // best[i][j] — the score of first[i..] against second[j..]; step — the match taken there.
  const best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const step = Array.from({ length: n }, () => new Array<Match | null>(m).fill(null));

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      let score = Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
      for (const [p, q] of PARTS) {
        if (i + p > n || j + q > m || joined(a, i, p) !== joined(b, j, q)) continue;
        const gap = gapMs(first[i]!, first[i + p - 1]!, second[j]!, second[j + q - 1]!);
        if (gap > SAME_WORD_WITHIN_MS) continue;
        const apart = Math.abs(first[i]!.startMs - second[j]!.startMs);
        // The nudge for time never adds up to a word: three minutes hold some 500 of them.
        const matched = 1 - Math.min(apart, 1_000) * 1e-6 + best[i + p]![j + q]!;
        if (matched > score) {
          score = matched;
          step[i]![j] = { first: i, second: j, firstParts: p, secondParts: q };
        }
      }
      best[i]![j] = score;
    }
  }

  const matches: Match[] = [];
  for (let i = 0, j = 0; i < n && j < m; ) {
    const match = step[i]![j];
    if (match) {
      matches.push(match);
      i += match.firstParts;
      j += match.secondParts;
    } else if (best[i + 1]![j]! >= best[i]![j + 1]!) i++;
    else j++;
  }
  return matches;
}

/** One word to one, then one to several and several to one. */
const PARTS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  ...Array.from({ length: MAX_PARTS - 1 }, (_, k) => k + 2).flatMap((parts): Array<[number, number]> => [
    [1, parts],
    [parts, 1],
  ]),
];

/**
 * A stretch heard differently, word by word: the second hearing's words, each with what the first
 * heard at that moment. Where the second heard nothing, the first's own words.
 */
function contestedWords(a: readonly HeardWord[], b: readonly HeardWord[]): ComparedWord[] {
  if (b.length === 0) return a.map((w) => ({ text: w.text, agreed: false, other: null }));
  const beside = b.map((): string[] => []);
  for (const word of a) {
    let nearest = 0;
    for (let k = 1; k < b.length; k++) {
      if (Math.abs(middle(b[k]!) - middle(word)) < Math.abs(middle(b[nearest]!) - middle(word))) nearest = k;
    }
    beside[nearest]!.push(word.text);
  }
  return b.map((w, k) => ({ text: w.text, agreed: false, other: beside[k]!.length > 0 ? beside[k]!.join(' ') : null }));
}

/** Silence between two stretches of the recording; 0 when they overlap. */
function gapMs(aFrom: HeardWord, aTo: HeardWord, bFrom: HeardWord, bTo: HeardWord): number {
  return Math.max(0, Math.max(aFrom.startMs, bFrom.startMs) - Math.min(aTo.endMs, bTo.endMs));
}

const middle = (w: HeardWord): number => (w.startMs + w.endMs) / 2;
const joined = (keys: readonly string[], from: number, parts: number): string => keys.slice(from, from + parts).join('');
const textOf = (words: readonly HeardWord[]): string => words.map((w) => w.text).join(' ');
/** Hyphens and apostrophes are spelling: *e-post* and *epost* are one word said. */
export const wordKey = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
