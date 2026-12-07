/**
 * The toneme drawn as two syllables (plan 91, П-25; OQ-144 (в)): the stressed one and the next,
 * each with an arrow — up, down or level — for «as it should be» and «as you said it».
 *
 * The two windows are cut from Azure's timing of the stressed vowel, never from breaks in the
 * curve: a voiceless consonant between the syllables (*jen·te*, *gut·ten*) leaves the curve
 * unvoiced there and only thins the second window. Both takes are cut by the same rule, from
 * what a stored reference keeps (its stressed vowel and the word's end, plan 88 step 8.2):
 * - first syllable — the stressed vowel itself;
 * - second — from the stressed vowel's end to the word's end, its tail included.
 * The second window therefore holds a voiced coda of the first syllable (*n* of *jente*) too;
 * it is the same in both takes, so «as it should be» and «as you said it» stay comparable.
 */

export type SyllableArrow = 'up' | 'down' | 'level';

export interface TonemeSyllables {
  /** The two syllables as written (*jen*, *te*); null when the word's spelling does not split into its sounds' syllables. */
  labels: [string, string] | null;
  reference: [SyllableArrow, SyllableArrow];
  learner: [SyllableArrow, SyllableArrow];
}

/** A rise or fall smaller than this, in semitones, is drawn level. */
export const SYLLABLE_LEVEL_WITHIN = 1;

/** Fewer voiced frames than this in a window tell nothing about its direction. */
export const SYLLABLE_MIN_VOICED = 3;

/**
 * The arrows of one take's melody: `points` from the stressed vowel's start, `stressedMs` the
 * vowel's length. Null when either window has too little voice — then no scheme is drawn.
 * The direction is the median of the last third of a window's voiced frames against the first
 * third's: one wild frame turns no arrow. Pure.
 */
export function syllableArrows(
  points: ReadonlyArray<number | null>,
  stepMs: number,
  stressedMs: number,
): [SyllableArrow, SyllableArrow] | null {
  const voiced = (fromMs: number, toMs: number): number[] =>
    points.flatMap((p, i) => (p !== null && i * stepMs >= fromMs && i * stepMs < toMs ? [p] : []));
  const first = arrowOf(voiced(0, stressedMs));
  const second = arrowOf(voiced(stressedMs, Number.POSITIVE_INFINITY));
  return first && second ? [first, second] : null;
}

function arrowOf(values: number[]): SyllableArrow | null {
  if (values.length < SYLLABLE_MIN_VOICED) return null;
  const third = Math.max(1, Math.floor(values.length / 3));
  const change = median(values.slice(-third)) - median(values.slice(0, third));
  return change >= SYLLABLE_LEVEL_WITHIN ? 'up' : change <= -SYLLABLE_LEVEL_WITHIN ? 'down' : 'level';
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
