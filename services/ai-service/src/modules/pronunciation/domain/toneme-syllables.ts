import { LEANING_AT } from './toneme-comparison.js';

/**
 * The toneme drawn as two syllables (plan 91, П-25; OQ-144 (в)): the stressed one and the next,
 * each with an arrow — up, down or level — for «as it should be» and «as you said it».
 *
 * 1.8-120 (07.12, the 86 toneme references of `nb`): a rise or fall measured inside each window
 * turned the arrows over when the windows moved by a few frames — a learner who sent the
 * reference itself was shown other arrows — and it did not tell the tonemes apart (toneme 1 and
 * toneme 2 both came out ↘ ↘ or ↘ → about as often). In the carrier the tonemes differ by the step
 * between the syllables, which is what the verdict measures (`onset − post`): toneme 1 stays low
 * (score ≈ 0.5), toneme 2 falls from a high onset (≈ 4.3). So:
 * - first arrow — where the voice goes inside the stressed vowel (Azure's timing of it; the
 *   stored one for a reference): median of the last third of its voiced frames against the first
 *   third's. Nearly always a fall, for either toneme;
 * - second arrow — the step into the next syllable, from the toneme score: down past
 *   `LEANING_AT` (where the verdict leans to toneme 2), up when the next syllable is at least
 *   `STEP_RISE_BY` above the onset, else level. A reference needs no new cut: its score is stored.
 * The learner's arrow is the reference's whenever the learner's value is within
 * `SYLLABLE_SAME_WITHIN` of the reference's: the same voice cut a few frames apart is the same
 * melody, and a sliver either side of a threshold is not a difference to show. With it, the first
 * arrow of a reference against itself held under ±10 ms of both vowel edges in 81 of 83 clips
 * (±20 ms: 75), against 67 / 54 with no tolerance; the second is read from a measure the verdict
 * already trusts.
 * The voice rises on «igjen» after the word for both tonemes alike, so nothing past the word is read.
 */

export type SyllableArrow = 'up' | 'down' | 'level';

export interface TonemeSyllables {
  /** The two syllables as written (*jen*, *te*); null when the word's spelling does not split into its sounds' syllables. */
  labels: [string, string] | null;
  reference: [SyllableArrow, SyllableArrow];
  learner: [SyllableArrow, SyllableArrow];
}

/** A rise or fall inside the stressed vowel smaller than this, in semitones, is drawn level. */
export const SYLLABLE_LEVEL_WITHIN = 1;

/** Fewer voiced frames than this in the stressed vowel tell nothing about its direction. */
export const SYLLABLE_MIN_VOICED = 3;

/** How far above the onset, in semitones, the next syllable must be to be drawn as a rise. */
export const STEP_RISE_BY = 1;

/** A learner's value this close to the reference's, in semitones, is drawn with the reference's arrow. */
export const SYLLABLE_SAME_WITHIN = 1.5;

/** One take's two values: the change inside the stressed vowel and its toneme score. */
export interface SyllableValues {
  stressedChange: number;
  score: number;
}

/**
 * The change inside the stressed vowel, in semitones: `points` from its start, `stressedMs` its
 * length. Null when it has too little voice (the reference's then draws no scheme; a learner's takes the
 * reference's arrow, 1.8-127). Median of the last third
 * of the voiced frames against the first third's: one wild frame turns no arrow. Pure.
 */
export function stressedChange(points: ReadonlyArray<number | null>, stepMs: number, stressedMs: number): number | null {
  const values = points.flatMap((p, i) => (p !== null && i * stepMs < stressedMs ? [p] : []));
  if (values.length < SYLLABLE_MIN_VOICED) return null;
  const third = Math.max(1, Math.floor(values.length / 3));
  return median(values.slice(-third)) - median(values.slice(0, third));
}

/** The arrows of both takes; the learner's falls back on the reference's within the tolerance. Pure. */
export function syllableArrows(
  reference: SyllableValues,
  learner: SyllableValues,
): { reference: [SyllableArrow, SyllableArrow]; learner: [SyllableArrow, SyllableArrow] } {
  const ref: [SyllableArrow, SyllableArrow] = [changeArrow(reference.stressedChange), stepArrow(reference.score)];
  const same = (a: number, b: number): boolean => Math.abs(a - b) < SYLLABLE_SAME_WITHIN;
  return {
    reference: ref,
    learner: [
      same(learner.stressedChange, reference.stressedChange) ? ref[0] : changeArrow(learner.stressedChange),
      same(learner.score, reference.score) ? ref[1] : stepArrow(learner.score),
    ],
  };
}

function changeArrow(change: number): SyllableArrow {
  return change >= SYLLABLE_LEVEL_WITHIN ? 'up' : change <= -SYLLABLE_LEVEL_WITHIN ? 'down' : 'level';
}

/** `score` = onset − post: a fall to the next syllable is positive. */
function stepArrow(score: number): SyllableArrow {
  return score > LEANING_AT ? 'down' : score <= -STEP_RISE_BY ? 'up' : 'level';
}

const VOWELS = new Set([...'aeiouyæøå']);
/** Two vowel letters that make one syllable in Norwegian spelling. */
const DIPHTHONGS = new Set(['ei', 'ai', 'au', 'øy', 'oy', 'ui', 'oi']);
/** Consonant letters that open a syllable together: *kj*, *skj*, *sj*, *gj*, *hj*, *hv*, *tj*. */
const ONSETS = ['skj', 'kj', 'sj', 'gj', 'hj', 'hv', 'tj'];

/**
 * The stressed syllable and the next one of a word as written, the stressed one being the
 * `stressedIndex`-th (0-based) of `syllableCount` syllables its sounds have. Spelling decides
 * only the cut: a run of consonants between two vowels gives its last letter (or an onset
 * cluster) to the next syllable (*jen·te*, *ka·ker*, *gut·ten*). Null when the spelling has
 * another number of vowel groups than the sounds have syllables, or nothing follows the
 * stressed one — a label is then not guessed. Pure.
 */
export function syllableLabels(word: string, stressedIndex: number, syllableCount: number): [string, string] | null {
  const letters = [...word.toLowerCase()];
  const nuclei: Array<{ start: number; end: number }> = [];
  for (let i = 0; i < letters.length; ) {
    if (!VOWELS.has(letters[i]!)) {
      i += 1;
      continue;
    }
    const pair = letters[i]! + (letters[i + 1] ?? '');
    const end = DIPHTHONGS.has(pair) ? i + 2 : i + 1;
    nuclei.push({ start: i, end });
    i = end;
  }
  if (nuclei.length !== syllableCount || stressedIndex < 0 || stressedIndex + 1 >= nuclei.length) return null;

  // Where each syllable begins: the first at 0, the others inside the consonants before their vowel.
  const starts = nuclei.map((nucleus, k) => {
    if (k === 0) return 0;
    const from = nuclei[k - 1]!.end;
    const cluster = letters.slice(from, nucleus.start).join('');
    if (cluster.length <= 1) return from;
    const onset = ONSETS.find((o) => cluster.endsWith(o) && o.length < cluster.length);
    return nucleus.start - (onset?.length ?? 1);
  });
  const original = [...word];
  const cut = (k: number): string => original.slice(starts[k], starts[k + 1] ?? original.length).join('');
  return [cut(stressedIndex), cut(stressedIndex + 1)];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
