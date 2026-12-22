/**
 * Which of an exercise's instructions a reader gets (plan 100, Р4): the reader's own language, then
 * the language the exercise is written in (`source_language`), then English, then whatever there is.
 *
 * One rule for every path that chooses — the engine's envelope, `/display` and every other read that
 * orders `instructions[]` — so they cannot drift into disagreeing. Before plan 100 the second step was
 * missing: a learner without an instruction in their language got the `en` row, and the web labelled
 * every instruction it wrote `en` whatever its language (1.8-172).
 */
export function instructionRank(
  language: string,
  preferredLanguage: string | undefined,
  sourceLanguage: string,
): number {
  if (preferredLanguage !== undefined && language === preferredLanguage) return 0;
  if (language === sourceLanguage) return 1;
  if (language === 'en') return 2;
  return 3;
}

/** Ordered rather than filtered, and stable: instructions of equal rank keep the order they came in. */
export function orderByInstructionLanguage<T>(
  items: readonly T[],
  languageOf: (item: T) => string,
  preferredLanguage: string | undefined,
  sourceLanguage: string,
): T[] {
  const rank = (item: T) => instructionRank(languageOf(item), preferredLanguage, sourceLanguage);
  return [...items].sort((a, b) => rank(a) - rank(b));
}

/** The first of `orderByInstructionLanguage`, or null when the exercise has no instruction. */
export function pickByInstructionLanguage<T>(
  items: readonly T[],
  languageOf: (item: T) => string,
  preferredLanguage: string | undefined,
  sourceLanguage: string,
): T | null {
  return (
    orderByInstructionLanguage(items, languageOf, preferredLanguage, sourceLanguage)[0] ?? null
  );
}
