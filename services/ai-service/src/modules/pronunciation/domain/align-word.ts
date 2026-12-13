import type { PronouncedPhoneme, PronouncedWord } from '../../providers/domain/speech-result.js';
import {
  parseNofabet,
  soundOf,
  splitSyllabic,
  type NofabetToken,
  type SoundFamily,
  type Stress,
} from './sound-inventory.js';

/** One transcription of the word from the pronunciation lexicon (plan 88, step 1). */
export interface LexiconVariant {
  /** Space-separated NoFAbet, stress digits on vowels: `KJ OEH1 K AX0 N`. */
  nofabet: string;
  pos?: string;
  /** The lexicon's features (`PLU|IND|NOM|MAS`); what part of speech alone cannot tell apart (step 4b). */
  feats?: string;
  /**
   * The form as the lexicon writes it — `kinn`, the name `Kinn`, the abbreviation `BI`: what tells
   * a name or an abbreviation from the word spelt the same (plan 91, 1.8-146 / 1.8-150).
   */
  wordform?: string;
}

/** A word as Azure scored it, sound by sound. */
export interface AssessedWord {
  text: string;
  error: PronouncedWord['error'];
  phonemes: PronouncedPhoneme[];
}

/**
 * One of Azure's sounds with its name from the lexicon. `symbol` is null where the word's
 * variants of this length disagree at this position (*det*: `D AX0` / `D EE1`) — the sound is
 * then timed and scored but not named. Its family may still be known: *uten* `UH` / `UU` are
 * both ʉ (§0.8 (6)).
 */
export interface AlignedSound {
  symbol: string | null;
  /** Every symbol the variants have here, distinct, in the variants' order; one when named. */
  symbols: string[];
  ipa: string | null;
  /** The inventory's family of the sound, when every variant's symbol here is of the same one. */
  family: SoundFamily | null;
  /** NoFAbet stress of a vowel or a syllabic consonant; null on consonants and where variants disagree. */
  stress: Stress | null;
  /** The word's primary-stressed vowel — what a toneme is measured on. */
  primary: boolean;
  startMs: number;
  durationMs: number;
  accuracy: number;
  /** The syllable the sound belongs to, 0-based in the word (plan 91, Ф4 / F3b). */
  syllable: number;
}

export type UnalignedReason =
  /** Omitted or inserted against the passage: Azure scored no sounds of the word as read. */
  | 'not_scored'
  /** Azure gave no phonemes (asked without `Granularity: Phoneme`). */
  | 'no_phonemes'
  /** Not in the lexicon; plan 88 Q2 — the word is reviewed as a whole. */
  | 'not_in_lexicon'
  /** No variant has as many sounds as Azure heard; which sound is which would be a guess. */
  | 'count_mismatch'
  /** Every variant uses a symbol the inventory does not have. */
  | 'unknown_symbol';

export type WordAlignment =
  | {
      status: 'aligned';
      text: string;
      sounds: AlignedSound[];
      /** The primary-stressed sound, when the variants agree on it. */
      primaryIndex: number | null;
      /**
       * Toneme of the word, when it carries one: the variants agree on it and a syllable follows
       * the stressed one (a final stressed syllable shows no contrast). Null on homographs that
       * differ in toneme (*tømmer* noun 1 / verb 2) — the context, not the lexicon, decides those.
       */
      tone: 1 | 2 | null;
      /** The variants the sounds were named from. */
      variants: string[];
    }
  | { status: 'unaligned'; text: string; reason: UnalignedReason; azureCount: number; lexiconCounts: number[] };

/**
 * Names Azure's sounds of one word by the lexicon (plan 88, step 3, §1). Azure tells where each
 * sound is and how well it was said but not which sound it is; the lexicon tells which, if the
 * two count the same sounds. A word whose count matches no variant is left unaligned — a sound
 * is never named by guess. A variant with a syllabic consonant also counts as Azure splits it
 * (step 9.1: *hesten* `NX0` or `AX0 N`). Pure: the caller looks the variants up.
 */
export function alignWord(word: AssessedWord, variants: LexiconVariant[]): WordAlignment {
  const azureCount = word.phonemes.length;
  const unaligned = (reason: UnalignedReason, lexiconCounts: number[] = []): WordAlignment => ({
    status: 'unaligned',
    text: word.text,
    reason,
    azureCount,
    lexiconCounts,
  });

  if (word.error === 'omission' || word.error === 'insertion') return unaligned('not_scored');
  if (azureCount === 0) return unaligned('no_phonemes');
  if (variants.length === 0) return unaligned('not_in_lexicon');

  // Each variant as written and, with a syllabic consonant, as Azure splits it (step 9.1).
  const parsed: [variant: string, tokens: NofabetToken[]][] = [];
  for (const v of variants) {
    const tokens = parseNofabet(v.nofabet);
    if (!tokens) continue;
    // A word boundary inside an entry («c/o») is no sound: Azure gives it no phoneme.
    const sounds = tokens.filter((t) => soundOf(t.symbol)?.kind !== 'boundary');
    parsed.push([v.nofabet, sounds]);
    const split = splitSyllabic(sounds, word.text);
    if (split) parsed.push([v.nofabet, split]);
  }
  if (parsed.length === 0) return unaligned('unknown_symbol');

  const matching = parsed.filter(([, tokens]) => tokens.length === azureCount);
  if (matching.length === 0) {
    const counts = [...new Set(parsed.map(([, t]) => t.length))].sort((a, b) => a - b);
    return unaligned('count_mismatch', counts);
  }

  const sounds: AlignedSound[] = word.phonemes.map((phoneme, i) => {
    const symbols = [...new Set(matching.map(([, tokens]) => tokens[i]!.symbol))];
    const symbol = symbols.length === 1 ? symbols[0]! : null;
    const marks = matching.map(([, tokens]) => tokens[i]!.stress);
    const stress = agreed(marks);
    const entry = symbol === null ? null : soundOf(symbol);
    return {
      symbol,
      symbols,
      ipa: entry?.ipa ?? null,
      family: agreed(symbols.map((s) => soundOf(s)!.family)),
      stress: stress ?? null,
      // Primary in every variant, whatever its toneme (*tømmer*: OEH1 / OEH2).
      primary: marks.every((m) => m === 1 || m === 2),
      startMs: phoneme.startMs,
      durationMs: phoneme.durationMs,
      accuracy: phoneme.accuracy,
      syllable: 0,
    };
  });
  syllablesOf(sounds);

  const primaries = sounds.flatMap((s, i) => (s.primary ? [i] : []));
  const primaryIndex = primaries.length === 1 ? primaries[0]! : null;
  const tones = new Set(matching.map(([, tokens]) => toneOf(tokens)));
  const tone = tones.size === 1 ? [...tones][0]! : null;

  const named = [...new Set(matching.map(([v]) => v))];
  return { status: 'aligned', text: word.text, sounds, primaryIndex, tone, variants: named };
}

/**
 * The toneme of a word by all its variants, before anything is heard (plan 88, step 6b): the one
 * its variants that carry one agree on; null when none carries one (a final stressed syllable);
 * `ambiguous` when two differ — a homograph (*tømmer* noun 1 / verb 2) whose toneme only its
 * meaning decides. A variant without one does not count against the others: *finger* the noun
 * (1) beside the verb's imperative (stressed last) is toneme 1 — which of them was said shows in
 * the sounds heard, not here.
 */
export function tonemeOfVariants(variants: readonly LexiconVariant[]): 1 | 2 | null | 'ambiguous' {
  const tones = new Set<1 | 2>();
  for (const v of variants) {
    const tokens = parseNofabet(v.nofabet);
    const tone = tokens ? toneOf(tokens.filter((t) => soundOf(t.symbol)?.kind !== 'boundary')) : null;
    if (tone !== null) tones.add(tone);
  }
  if (tones.size > 1) return 'ambiguous';
  return tones.size === 1 ? [...tones][0]! : null;
}

/**
 * Whether every reading the sounds were fitted to has a single syllable — a word that, as said,
 * carries no toneme: the verb *er* `AE1 R` beside the noun's `EE1 AX0 R` (plan 91, 1.8-152).
 */
export function fitsOneSyllable(alignment: Extract<WordAlignment, { status: 'aligned' }>): boolean {
  return alignment.variants.every((nofabet) => {
    const tokens = parseNofabet(nofabet);
    return tokens !== null && tokens.filter((t) => t.stress !== null).length === 1;
  });
}

/** The toneme of one variant: of its single primary stress, if a syllable follows it. */
function toneOf(tokens: NofabetToken[]): 1 | 2 | null {
  const primaries = tokens.flatMap((t, i) => (t.stress === 1 || t.stress === 2 ? [i] : []));
  if (primaries.length !== 1) return null;
  const at = primaries[0]!;
  const syllableAfter = tokens.slice(at + 1).some((t) => t.stress !== null);
  return syllableAfter ? (tokens[at]!.stress as 1 | 2) : null;
}

/** The one value all variants have here, or null when they differ. */
function agreed<T>(values: T[]): T | null {
  return values.every((v) => v === values[0]) ? values[0]! : null;
}

/**
 * Gives each sound its syllable, in place (plan 91, Ф4 / F3b). A vowel or a syllabic consonant — a sound
 * with a stress mark, or a vowel / diphthong of the inventory where the readings disagree on the mark — is
 * a syllable's nucleus. Of the consonants between two nuclei the last begins the next syllable and the
 * rest end the previous one (*hes·ten*, *gu·ten*, *ka·ker*); those before the first nucleus join the
 * first syllable, those after the last join the last. The same cut `syllableLabels` makes in the spelling.
 */
export function syllablesOf(sounds: AlignedSound[]): void {
  const isNucleus = (s: AlignedSound): boolean => {
    if (s.stress !== null) return true;
    const kind = s.symbol === null ? null : soundOf(s.symbol)?.kind;
    return kind === 'vowel' || kind === 'diphthong';
  };
  const nuclei = sounds.flatMap((s, i) => (isNucleus(s) ? [i] : []));
  if (nuclei.length === 0) return;
  sounds.forEach((sound, i) => {
    const before = nuclei.filter((n) => n < i).length; // nuclei already passed
    if (nuclei.includes(i)) {
      sound.syllable = before;
      return;
    }
    if (before === 0) {
      sound.syllable = 0;
      return;
    }
    if (before === nuclei.length) {
      sound.syllable = nuclei.length - 1;
      return;
    }
    // Between nuclei `before - 1` and `before`: only the last consonant of the run goes forward.
    const next = nuclei[before]!;
    sound.syllable = i === next - 1 ? before : before - 1;
  });
}
