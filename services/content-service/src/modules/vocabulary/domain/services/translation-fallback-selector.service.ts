import { Injectable } from '@nestjs/common';

/**
 * Minimal shape required for fallback selection.
 * Both VocabularyItemTranslationEntity and VocabularyExampleTranslationEntity
 * satisfy this interface.
 */
export interface TranslatableEntry {
  translationLanguage: string;
  /** When the translation was written — the earliest one is the author's original. */
  createdAt?: Date;
}

export interface FallbackSelectionResult<T extends TranslatableEntry> {
  translation: T | null;
  fallbackUsed: boolean;
  /** true when no translation is available at all — display word/example in target language only */
  immersionMode: boolean;
}

/**
 * The translation a learner is shown (plan 91, 1.8-163):
 *
 *   1. the learner's language (exact match)            → fallbackUsed: false
 *   2. any of the learner's known languages, in order  → fallbackUsed: true
 *   3. the material's language, when the caller knows  → fallbackUsed: true
 *      it — the course's `base_language`, the
 *      exercise's `source_language` (plan 100, step 3)
 *   4. the translation written first, i.e. the author's → fallbackUsed: true
 *      original (a course written in Russian shows
 *      Russian)
 *   5. nothing at all                                  → null
 *
 * Step 4 replaced an English step that left a Ukrainian learner of a Russian-only course
 * with «translation unavailable» on every word; step 3 settles a list whose first-written
 * translation is not the course's language. Ties in step 4 keep the array order.
 */
export function pickTranslation<T extends TranslatableEntry>(
  translations: readonly T[],
  preferredLanguage: string | undefined,
  knownLanguages: readonly string[] = [],
  materialLanguage?: string,
): { translation: T | null; fallbackUsed: boolean } {
  if (translations.length === 0) return { translation: null, fallbackUsed: false };
  const exact = translations.find((t) => t.translationLanguage === preferredLanguage);
  if (exact) return { translation: exact, fallbackUsed: false };
  for (const language of [...knownLanguages, ...(materialLanguage ? [materialLanguage] : [])]) {
    const known = translations.find((t) => t.translationLanguage === language);
    if (known) return { translation: known, fallbackUsed: true };
  }
  return { translation: originalOf(translations), fallbackUsed: true };
}

function originalOf<T extends TranslatableEntry>(translations: readonly T[]): T {
  return translations.reduce((first, t) =>
    t.createdAt && first.createdAt && t.createdAt.getTime() < first.createdAt.getTime() ? t : first,
  );
}

/**
 * Selects the translation of a vocabulary item or usage example by `pickTranslation`.
 * Registered as a provider for DI convenience; contains no side effects.
 */
@Injectable()
export class TranslationFallbackSelectorService {
  select<T extends TranslatableEntry>(input: {
    translations: T[];
    studentNativeLanguage: string;
    /** Languages the student knows, in preference order (most preferred first). */
    studentKnownLanguages: string[];
    targetLanguage: string;
  }): FallbackSelectionResult<T> {
    const { translation, fallbackUsed } = pickTranslation(
      input.translations,
      input.studentNativeLanguage,
      input.studentKnownLanguages,
    );
    return { translation, fallbackUsed, immersionMode: translation === null };
  }
}
