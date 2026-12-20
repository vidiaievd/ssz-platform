import {
  DEFAULT_EXPLANATION_LANGUAGE,
  isExplanationLanguage,
  type ExplanationLanguage,
} from '@ssz/contracts';

/**
 * The rules plan 100 fills the existing data by (session A0, owner's answers 20.12.2026): which
 * language a mislabelled instruction is really in, which language a course is explained in, which
 * language an exercise's texts are written in. Pure — `prisma/tools/fill-base-language.ts` reads the
 * rows and writes what these answer; the relabel pass of step 7 reuses `guessTextLanguage`.
 */

/** A language code as stored, made comparable: `ua` was written once for Ukrainian (step 8). */
export function normalizeLanguageCode(code: string): string {
  const lower = code.trim().toLowerCase();
  return lower === 'ua' ? 'uk' : lower;
}

export interface TextLanguageGuess {
  language: ExplanationLanguage;
  /** False: a guess worth a line in the report, not a write. */
  sure: boolean;
}

const UKRAINIAN_LETTERS = /[іїєґ]/i;
const RUSSIAN_LETTERS = /[ыэъё]/i;
const CYRILLIC = /[\u0400-\u04FF]/;
const NORWEGIAN_LETTERS = /[æøå]/i;

// Words an instruction is made of. Not a language detector — enough to tell the three Latin
// labels apart in short imperative sentences («Sorter substantivene etter kjønn.»).
// prettier-ignore
const NORWEGIAN_WORDS = new Set([
  'og', 'er', 'i', 'på', 'du', 'det', 'den', 'de', 'en', 'et', 'til', 'med', 'som', 'ut', 'om',
  'etter', 'fra', 'hva', 'skriv', 'les', 'hør', 'svar', 'fyll', 'velg', 'sorter', 'marker',
  'finn', 'teksten', 'setningene', 'setningen', 'setninger', 'ordet', 'ordene', 'riktige', 'riktig',
  'gale', 'oppgaven', 'slik', 'dem', 'hele', 'høyt', 'tydelig', 'skjemaet', 'opptaket',
]);
// prettier-ignore
const ENGLISH_WORDS = new Set([
  'the', 'and', 'to', 'of', 'a', 'an', 'is', 'are', 'each', 'in', 'on', 'with', 'for', 'from',
  'what', 'choose', 'complete', 'read', 'listen', 'write', 'fill', 'select', 'sort', 'mark', 'find',
  'text', 'sentence', 'sentences', 'word', 'words', 'exercise', 'correct', 'questions', 'question',
  'answer', 'new', 'instructions', 'greeting', 'dialogue', 'aloud', 'clearly',
]);

/**
 * The language a short text of instructions is written in.
 *
 * Cyrillic first: і / ї / є / ґ is Ukrainian, ы / э / ъ / ё Russian; any other Cyrillic text is
 * Russian on a guess (`sure: false` — «Виконайте вправу» has none of the marks). Latin text counts
 * the instruction words of Norwegian and English; a tie goes to æ / ø / å, else English, and a text
 * with no such word at all is a guess too.
 */
export function guessTextLanguage(text: string): TextLanguageGuess {
  if (CYRILLIC.test(text)) {
    if (UKRAINIAN_LETTERS.test(text)) return { language: 'uk', sure: true };
    if (RUSSIAN_LETTERS.test(text)) return { language: 'ru', sure: true };
    return { language: 'ru', sure: false };
  }

  const words = text.toLowerCase().match(/[a-zæøå]+/g) ?? [];
  let norwegian = 0;
  let english = 0;
  for (const word of words) {
    if (NORWEGIAN_WORDS.has(word)) norwegian++;
    if (ENGLISH_WORDS.has(word)) english++;
  }
  const marked = NORWEGIAN_LETTERS.test(text);
  if (norwegian > english) return { language: 'nb', sure: true };
  if (english > norwegian) return { language: 'en', sure: true };
  return { language: marked ? 'nb' : 'en', sure: norwegian > 0 };
}

export interface CourseLanguageChoice {
  language: ExplanationLanguage;
  /** `votes` — the most frequent; `tie` / `none` — the school's language, else the default. */
  basis: 'votes' | 'tie' | 'none';
  /** The votes counted, after dropping the taught language when others were there. */
  counted: Record<string, number>;
  /** The taught language was dropped although it outnumbered the winner (A0-1, "спорный"). */
  disputed: boolean;
}

/**
 * The language a course (or a module, a collection outside any course) is explained in, from the
 * languages of the texts in its tree: instructions of its exercises, translations of its words,
 * variants of its lessons — one vote per row.
 *
 * Votes in the taught language do not count while there is any other (A0-1): Norwegian
 * instructions in a Norwegian course are immersion, not the language it explains in. The most
 * frequent wins; a tie or no votes at all go to the school's language, else `uk` (A0-2).
 */
export function chooseCourseLanguage(
  votes: Record<string, number>,
  targetLanguage: string,
  schoolLanguage: string | null,
): CourseLanguageChoice {
  const counted: Record<string, number> = {};
  for (const [code, n] of Object.entries(votes)) {
    const language = normalizeLanguageCode(code);
    if (!isExplanationLanguage(language) || n <= 0) continue;
    counted[language] = (counted[language] ?? 0) + n;
  }

  const taught = normalizeLanguageCode(targetLanguage);
  const taughtVotes = counted[taught] ?? 0;
  const others = Object.keys(counted).filter((language) => language !== taught);
  if (others.length > 0) delete counted[taught];

  const fallback = fallbackLanguage(schoolLanguage);
  const ranked = Object.entries(counted).sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0) return { language: fallback, basis: 'none', counted, disputed: false };
  if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) {
    return { language: fallback, basis: 'tie', counted, disputed: false };
  }

  const [winner, winnerVotes] = ranked[0];
  return {
    language: winner as ExplanationLanguage,
    basis: 'votes',
    counted,
    disputed: others.length > 0 && taughtVotes > winnerVotes,
  };
}

export interface InstructionLanguageRow {
  language: string;
  createdAt: Date;
}

export interface ExerciseLanguageChoice {
  language: ExplanationLanguage;
  basis: 'single_instruction' | 'course' | 'earliest_instruction' | 'default';
}

/**
 * The language an exercise's texts are written in (A0, point 2): its only instruction's; with none
 * or several — the language of the course it sits in, when that language is among them or there
 * are none; else the earliest instruction's. Outside any course with no instruction — the school's
 * language, else `uk`. Labels are read after the relabel pass.
 */
export function chooseExerciseLanguage(
  instructions: readonly InstructionLanguageRow[],
  courseLanguages: readonly string[],
  schoolLanguage: string | null,
): ExerciseLanguageChoice {
  const rows = instructions
    .map((row) => ({ language: normalizeLanguageCode(row.language), createdAt: row.createdAt }))
    .filter((row) => isExplanationLanguage(row.language));

  if (rows.length === 1) {
    return { language: rows[0].language as ExplanationLanguage, basis: 'single_instruction' };
  }

  const written = new Set(rows.map((row) => row.language));
  const course = courseLanguages
    .map(normalizeLanguageCode)
    .find(
      (language) => isExplanationLanguage(language) && (rows.length === 0 || written.has(language)),
    );
  if (course) return { language: course as ExplanationLanguage, basis: 'course' };

  if (rows.length > 0) {
    const earliest = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
    return { language: earliest.language as ExplanationLanguage, basis: 'earliest_instruction' };
  }
  return { language: fallbackLanguage(schoolLanguage), basis: 'default' };
}

function fallbackLanguage(schoolLanguage: string | null): ExplanationLanguage {
  const school = schoolLanguage ? normalizeLanguageCode(schoolLanguage) : null;
  return school && isExplanationLanguage(school) ? school : DEFAULT_EXPLANATION_LANGUAGE;
}
