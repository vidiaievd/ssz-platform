/**
 * Whether a second hearing of a take heard the word asked for (plan 91, 1.8-151, OQ-151 (в)).
 *
 * The toneme step reads the take against its carrier sentence, and Azure then lays the word's
 * sounds over whatever was said: another word of as many sounds came back with a toneme verdict
 * (34 of 96 synthesised takes of other words, accuracy up to 94). A recogniser that is not primed
 * with the sentence — NB-Whisper, the sidecar of `voice_review` — writes down what it hears: it
 * heard the target in 44 / 48 right takes and 0 / 96 others. A take is judged when the recogniser
 * heard the word, or when Azure is sure of it on its own (`TRUSTED_TAKE_WORD_ACCURACY`).
 *
 * The recogniser spells what it hears, and some sounds it writes down as the learner's language
 * would (1.8-147: *by* → «bi», *tak* → «takk»), so the comparison forgives those: a letter the
 * language's recogniser mixes up counts as its look-alike, and a doubled letter as a single one.
 */

/** From this Azure score up the word is taken as said without asking the second hearing (OQ-151: 4 / 96 others pass). */
export const TRUSTED_TAKE_WORD_ACCURACY = 75;

/**
 * Letters a recogniser writes for another, per language — data, not code: a language without an
 * entry is compared letter for letter (doubled letters still forgiven).
 */
const HEARD_ALIKE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  // NB-Whisper writes y as i (by → «bi», 1.8-147).
  nb: { y: 'i' },
};

/** The word as the comparison sees it: lower case, look-alike letters folded, doubled letters single. */
export function hearingForm(word: string, language: string): string {
  const alike = HEARD_ALIKE[language] ?? {};
  const folded = [...word.toLowerCase()].map((ch) => alike[ch] ?? ch).join('');
  return folded.replace(/(\p{L})\1+/gu, '$1');
}

/** True when one of `heard` (lexical words of the transcript) is `word`, forgiving what the recogniser confuses. */
export function heardWord(heard: readonly string[], word: string, language: string): boolean {
  const wanted = hearingForm(word, language);
  return wanted.length > 0 && heard.some((w) => hearingForm(w, language) === wanted);
}
