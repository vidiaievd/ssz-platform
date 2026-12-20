/**
 * Languages a course is explained in (plan 100, Р2–Р4): the language its author writes instructions,
 * explanations and word translations in — not the language it teaches (`targetLanguage`).
 *
 * The same four as the interface locales. Adding one needs no migration (the columns are plain
 * `varchar(10)`), but every client must be able to show the language's name first.
 */
export const EXPLANATION_LANGUAGES = ['uk', 'ru', 'nb', 'en'] as const;

export type ExplanationLanguage = (typeof EXPLANATION_LANGUAGES)[number];

/**
 * What a course or an exercise falls back to when nothing says better — no school language, no
 * written text to go by (plan 100, A0-2: owner's decision 20.12.2026, `uk`, not `ru`).
 */
export const DEFAULT_EXPLANATION_LANGUAGE: ExplanationLanguage = 'uk';

export function isExplanationLanguage(value: unknown): value is ExplanationLanguage {
  return typeof value === 'string' && (EXPLANATION_LANGUAGES as readonly string[]).includes(value);
}
