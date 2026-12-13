// Drill material of the scored `sound` atoms (plan 86, step 13.2) — data of seed-sound-atoms.ts,
// read by the pronunciation session of exercise-engine (step 13.4) through
// `GET internal/sound-atoms/drill`.
//
// Only the scored families: a session judges each take by ai-service's measurement, and the
// unscored ones (retroflex, schwa, r) are never measured. Per family:
//   - `words` and `longer` — the ladder (plan 91, pronunciation phase 5, F3a): `words` hold the sound
//     in a word of one syllable — the first rung — and `longer` in a word of two or more — the second;
//     a course line is the third. Every word is checked against the pronunciation lexicon by
//     prisma/tools/sound-drill.ts: the word is in it, its sounds include one the family is scored on in
//     a single word (`symbols.word`), and its syllables match its rung.
//     Since plan 91, phase 5 (F1) the session says every sound's word alone, against a reference of
//     the word alone (media `word_reference_clips`); only the toneme keeps the carrier frame «Nå sier
//     jeg … igjen.». A word is in the drill only when Azure tells the sound from the learner's
//     substitute on the word said alone, by all three voices (phase 3, R1:
//     ssz-platform-web/docs/plan/91-pronunciation-drafts/research/; `infrastructure/scripts/
//     plan-91-word-without-frame.mts`, `EXTRA=family:word,…` for a candidate).
//   - `pairs` — only `vowel_length` (long — short) and `tone` (toneme 1 — toneme 2): the contrast
//     is the point, so they are heard and said together. The short member of a length pair is not
//     scored by itself (Azure does not judge short vowels, plan 88 §0.5b); the check exempts it.
//     The toneme's words all have two syllables (a toneme needs a syllable after the stress): its
//     ladder is word → pair, `longer` stays empty and the syllable check skips it.
//   - `diagnostic` — the one word the cold start says for this family (§5.5a): one word per
//     family, said once, before any card exists. Chosen to hold no other scored family where
//     possible, so a weak result is not blamed on a neighbour.
// Phrases are not written here: they are the course's own short lines, picked by the same tool
// into sound-drill-phrases.json.
//
// `symbols` are the NoFAbet symbols ai-service scores for the family in each context — a copy of
// the thresholds in ai-service's `nb-sounds.data.ts`, kept equal by a test there
// (`sound-atom-catalog.consistency.spec.ts`). `fluent: []` = the family is not scored in running
// speech, so it gets no phrases (vowel length, §0.5b; the toneme is checked on words only).

export interface SoundAtomDrill {
  symbols: { word: string[]; fluent: string[] };
  /** The first rung: words of one syllable (the toneme's: all its words). */
  words: string[];
  /** The second rung: words of two syllables or more. */
  longer: string[];
  pairs: Array<[string, string]>;
  diagnostic: string;
  /**
   * Phrases judged only on `words` / `longer` and their inflections (*kjæresten*, *byen*), not on
   * every word holding the sound. For a family where Azure cannot tell the sound from the learner's
   * substitute on most words (plan 86, step 14.3: `infrastructure/scripts/plan-86-sound-blindspots.mts`),
   * the words are cut to those it tells, and a phrase must not be passed on a word it does not.
   */
  carriersFromWords?: boolean;
}

/** Keyed by `soundAtomKey(language, family)`; exactly the scored atoms of sound-atoms.ts. */
export const SOUND_ATOM_DRILL: Readonly<Record<string, SoundAtomDrill>> = {
  'nb:kj': {
    symbols: { word: ['KJ'], fluent: ['KJ'] },
    // R1 (phase 3): only kyss and kinn tell kj from «sj» / «k» alone. kjekk («k» passes 68–99) and
    // kjæreste («sj» 55 at threshold 53) are out. Longer words: picked in phase 5, session 2.
    words: ['kyss', 'kinn'],
    longer: [],
    pairs: [],
    diagnostic: 'kyss',
    carriersFromWords: true,
  },
  'nb:sj': {
    symbols: { word: ['SJ'], fluent: ['SJ'] },
    // R1: ski, skinke (sk passes at 100), sky (the right word misses) and skjære (Iselin 58) are out.
    words: ['sju', 'skje', 'sjø', 'sjef', 'skjønn'],
    longer: ['skjorte', 'stasjon', 'skjema', 'sjokolade', 'informasjon', 'sjelden'],
    pairs: [],
    diagnostic: 'skjorte',
  },
  'nb:y': {
    symbols: { word: ['YY', 'YH'], fluent: ['YY', 'YH'] },
    // R1: by only; fly is out («fli» passes at 100). The reference clip itself misses the word
    // threshold (90) on lys, syv, ny, lyd, dyr, sykkel, mye (plan 86, step 14.3). More words: session 2.
    words: ['by'],
    longer: [],
    pairs: [],
    diagnostic: 'by',
    carriersFromWords: true,
  },
  'nb:uu': {
    symbols: { word: ['UU', 'UH'], fluent: ['UU', 'UH'] },
    // R1: hund, buss tell «u» nowhere; ut, mus, tusen, gutt only in the frame; kul not checked.
    words: ['hus', 'bru', 'ku', 'tur', 'full', 'jul'],
    longer: ['lue', 'stue'],
    pairs: [],
    diagnostic: 'hus',
  },
  'nb:oe': {
    symbols: { word: ['OE', 'OEH'], fluent: ['OE', 'OEH'] },
    // R1: søt, høst miss alone for one voice (Finn 46 / 0); grønn, først tell only in the frame;
    // kjøre tells nowhere; møte not checked. The cold start was søt.
    words: ['øl', 'brød', 'rød', 'dør', 'snø'],
    longer: ['søster', 'bønner', 'høre', 'nøkkel'],
    pairs: [],
    diagnostic: 'brød',
  },
  'nb:ae': {
    symbols: { word: ['AE'], fluent: ['AE'] },
    // R1, checked against a real word with [eː] (nær → ner …): vær tells nothing, trær is on the
    // edge (79 at 80); the rest of the old list has no such word and was not checked. The cold start was her.
    words: ['nær', 'tær', 'bær', 'lær', 'sær'],
    longer: ['bære'],
    pairs: [],
    diagnostic: 'tær',
  },
  'nb:vowel_length': {
    symbols: { word: ['AA', 'EE', 'II', 'OO', 'OA'], fluent: [] },
    // R1: vis / viss is not told apart; tal misses as said right; dag, sol, is — the short one is not caught.
    words: ['tak', 'fin', 'hat', 'pen', 'mat', 'stil'],
    longer: ['lese'],
    pairs: [
      ['tak', 'takk'],
      ['fin', 'finn'],
      ['hat', 'hatt'],
      ['pen', 'penn'],
      ['mat', 'matt'],
      ['stil', 'still'],
    ],
    diagnostic: 'tak',
  },
  'nb:tone': {
    symbols: { word: [], fluent: [] },
    words: [
      'bønder',
      'bønner',
      'fisken',
      'fiske',
      'vinter',
      'vinne',
      'onkel',
      'tante',
      'gutten',
      'jente',
      'kino',
      'kirke',
      'sykkel',
      'lykke',
      'dagen',
      'sove',
    ],
    longer: [],
    // Toneme 1 first, toneme 2 second; the tool checks both against the lexicon.
    pairs: [
      ['bønder', 'bønner'],
      ['fisken', 'fiske'],
      ['vinter', 'vinne'],
      ['onkel', 'tante'],
      ['gutten', 'jente'],
      ['kino', 'kirke'],
      ['sykkel', 'lykke'],
      ['dagen', 'sove'],
    ],
    diagnostic: 'jente',
  },
};

/** Phrases kept per family: enough for a week of sessions without the same line twice in a row. */
export const PHRASES_PER_ATOM = 20;

/** The longest line a single take holds (§5.5 Q29). */
export const PHRASE_MAX_WORDS = 8;
