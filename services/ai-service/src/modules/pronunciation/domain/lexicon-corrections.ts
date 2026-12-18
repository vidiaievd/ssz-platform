/**
 * Known faults of NB Uttale østnorsk, corrected as the lexicon is read (plan 99, §7.1 item 1).
 * The table keeps the source as it came; the services see the corrected transcription.
 *
 * *tj* is [ç] (`KJ`) in Norwegian, and the lexicon says so for most words (*tjern*, *tjukk*,
 * *tjuv*: `KJ`). The family of *tjene* and *tjue* is written `T J` instead (*tjue* `T J UU2 AX0`,
 * *tjener*, *tjeneste*, *betjene*, *helsetjenesten* …: 357 words that begin with it, ~1 100
 * compounds), while *tjueen* is `KJ`. Azure hears one sound there, so the aligner could not lay
 * its sounds over `T J` and judged those words as a whole, never on `nb:kj`.
 */

/** Vowels of the *tjen-* / *tjue* morpheme: long or short *e*, long or short *u*, a reduced *e*. */
const MORPHEME_VOWELS = new Set(['EE', 'EH', 'UU', 'UH', 'AX']);

/** A reduced vowel only after these spellings (*opptjening*, *helsetjenesteforskning*), never in *gytjen*, *vitjende*. */
const REDUCED_TJEN = /^tjen(ing|est|st)/;

/**
 * The transcription with the *tj* of *tjene* / *tjue* read as `KJ`; any other transcription as it
 * came. `wordform` is the word as written.
 *
 * - A word written with *tj* first and transcribed `T J` first: always (every Norwegian *tj-*).
 * - Inside a word: only when the written *tj* starts *tjen…* or *tjue* and the transcription has
 *   as many `T J` pairs as the spelling has *tj* (else the pairs cannot be told apart and the word
 *   stays). An *r* merged into the *t* (`RT J`, *fortjene*) stays an *r*: `R KJ`, as the lexicon
 *   writes *forkjølet*. Real *t* + *j* stays: *stafett-jentene* (`T J EH`), *gytje-n* (`T J AX0`).
 */
export function correctNbTranscription(wordform: string, nofabet: string): string {
  const word = wordform.toLowerCase();
  const tokens = nofabet.trim().split(/\s+/);

  let fromLetter = 0;
  let fromToken = 0;
  if (word.startsWith('tj') && tokens[0] === 'T' && tokens[1] === 'J') {
    tokens.splice(0, 2, 'KJ');
    fromLetter = 2;
    fromToken = 1;
  }

  const spelled: number[] = [];
  for (let i = word.indexOf('tj', fromLetter); i >= 0; i = word.indexOf('tj', i + 2)) spelled.push(i);
  const pairs: number[] = [];
  for (let k = fromToken; k < tokens.length - 1; k++) {
    if ((tokens[k] === 'T' || tokens[k] === 'RT') && tokens[k + 1] === 'J') pairs.push(k);
  }
  if (spelled.length === 0 || spelled.length !== pairs.length) return tokens.join(' ');

  // Right to left, so that the indices of the pairs still to come stay true.
  for (let n = pairs.length - 1; n >= 0; n--) {
    const k = pairs[n];
    if (!isTjenOrTjue(word, spelled[n], tokens[k + 2])) continue;
    if (tokens[k] === 'RT') tokens.splice(k, 2, 'R', 'KJ');
    else tokens.splice(k, 2, 'KJ');
  }
  return tokens.join(' ');
}

/** The *tj* at `at` begins the morpheme of *tjene* / *tjue*, judged by the letters and the vowel after it. */
function isTjenOrTjue(word: string, at: number, vowelToken: string | undefined): boolean {
  const rest = word.slice(at);
  if (!rest.startsWith('tjen') && !rest.startsWith('tjue')) return false;
  const vowel = vowelToken?.replace(/[0-3]$/, '');
  if (!vowel || !MORPHEME_VOWELS.has(vowel)) return false;
  if (vowel === 'AX') return REDUCED_TJEN.test(rest);
  // *jente* after a stem in *t* (*stafett-jentene*, *utbrett-jentes*) is short; *uttjent* is long.
  if (vowel === 'EH' && rest.startsWith('tjent') && word[at - 1] === 't') return false;
  return true;
}
