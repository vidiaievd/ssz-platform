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
    // kjæreste («sj» 55 at threshold 53) are out. Phase 5, session 2 (17 candidates, research/f5):
    // only kjede tells both, and it gets no word reference (two tonemes, `tone_ambiguous`); on the
    // rest a ç-like «sj» passes the low threshold (53) — kjeks, kjøp, kjent, kjempe, kjole, kjøkken,
    // kilo, kirke — or «k» does too (kyst, kiste, kylling). No second rung: two short words (1.8-153).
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
    // Phase 5, session 2: lue and stue (toneme 2) got no word reference — every voice says them
    // alone with toneme 1 (1.8-145); toneme-1 julen and kultur tell «u» alone instead (brua: its IPA
    // control is not heard as the word; gutten: «u» passes).
    words: ['hus', 'bru', 'ku', 'tur', 'full', 'jul'],
    longer: ['julen', 'kultur'],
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
    // Phase 5, session 2: bære (toneme 2) got no word reference (1.8-145); toneme-1 bæret tells
    // «e» alone (trærne: its IPA control is not heard as the word).
    words: ['nær', 'tær', 'bær', 'lær', 'sær'],
    longer: ['bæret'],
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
  'nb:l': {
    symbols: { word: ['L'], fluent: [] },
    // Plan 91, pronunciation phase 3, R2 and phase 5, session 2 (F5; research/f5/accent): the dark
    // Russian «л» said alone — IPA [ɫ] and a Russian voice reading Cyrillic — stays below the word
    // threshold (80) on these, the right l scores 100 by all three voices. Out: skal, ball, salt,
    // alder (the dark l passes at 94–100), smal, male (the Russian reading passes at 86–90).
    // Running speech is not scored, so the ladder has no line.
    words: ['vil', 'til', 'lang', 'lam', 'kald', 'lov'],
    longer: ['alle', 'lage', 'lampe', 'lomme', 'kalle', 'lukke'],
    pairs: [],
    diagnostic: 'til',
  },
  'nb:h': {
    symbols: { word: ['H'], fluent: [] },
    // R2 and F5: the Russian «х» said alone (IPA [x], a Russian voice) stays below 80 on these, the
    // right h scores 99–100. hel and heter by the Russian reading only (40, 0): their IPA control is
    // not heard as the word (42, 74), so the IPA «х» does not count. Out: har (the right word misses
    // by two voices), hilse (IPA «х» 86), hals (two readings, the tool cannot align it). The
    // Ukrainian «г» [ɦ] is near enough and not an error here (the card says so); Azure often does not
    // hear it as the word at all.
    words: ['han', 'ha', 'hun', 'hus', 'hat', 'hav', 'hel'],
    longer: ['hage', 'huske', 'heter', 'hente', 'henne', 'hotell', 'hytte'],
    pairs: [],
    diagnostic: 'han',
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
