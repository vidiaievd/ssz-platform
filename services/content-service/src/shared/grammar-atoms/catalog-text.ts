const FALLBACK_LOCALE = 'en';

/** The primary subtag of a locale (`nb-NO` → `nb`); anything else is English. */
export function normaliseCatalogLocale(locale: string): string {
  const match = /^([a-z]{2,3})(?:[-_][a-z0-9]+)*$/i.exec(locale.trim());
  return match ? match[1].toLowerCase() : FALLBACK_LOCALE;
}

/** The locales to read for one asked: itself and English. */
export function catalogLocales(locale: string): string[] {
  return [...new Set([locale, FALLBACK_LOCALE])];
}

/** The asked locale's text, else English. */
export function pickCatalogText<T extends { locale: string }>(
  texts: readonly T[],
  locale: string,
): T | null {
  return (
    texts.find((t) => t.locale === locale) ??
    texts.find((t) => t.locale === FALLBACK_LOCALE) ??
    null
  );
}
