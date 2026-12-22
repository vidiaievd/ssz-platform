import {
  TranslationFallbackSelectorService,
  pickTranslation,
} from './translation-fallback-selector.service.js';

describe('TranslationFallbackSelectorService', () => {
  const selector = new TranslationFallbackSelectorService();

  const makeTranslation = (lang: string, createdAt?: Date) => ({
    translationLanguage: lang,
    createdAt,
  });

  const BASE_INPUT = {
    studentNativeLanguage: 'ru',
    studentKnownLanguages: ['de', 'fr'],
    targetLanguage: 'no',
  };

  it('returns the native-language translation with fallbackUsed=false', () => {
    const translations = [makeTranslation('en'), makeTranslation('ru'), makeTranslation('de')];
    const result = selector.select({ ...BASE_INPUT, translations });

    expect(result.translation?.translationLanguage).toBe('ru');
    expect(result.fallbackUsed).toBe(false);
    expect(result.immersionMode).toBe(false);
  });

  it('falls back to the first matching known language in preference order', () => {
    // No 'ru', but 'de' and 'fr' are in known list (de first)
    const translations = [makeTranslation('en'), makeTranslation('fr'), makeTranslation('de')];
    const result = selector.select({ ...BASE_INPUT, translations });

    expect(result.translation?.translationLanguage).toBe('de');
    expect(result.fallbackUsed).toBe(true);
    expect(result.immersionMode).toBe(false);
  });

  it('respects known-language preference order (fr before de when de is absent)', () => {
    const translations = [makeTranslation('en'), makeTranslation('fr')];
    const result = selector.select({ ...BASE_INPUT, translations });

    expect(result.translation?.translationLanguage).toBe('fr');
    expect(result.fallbackUsed).toBe(true);
  });

  it('falls back to the original — the translation written first — when no preferred one exists (1.8-163)', () => {
    const translations = [
      makeTranslation('en', new Date('2026-02-01')),
      makeTranslation('uk', new Date('2026-01-01')),
    ];
    const result = selector.select({ ...BASE_INPUT, translations });

    expect(result.translation?.translationLanguage).toBe('uk');
    expect(result.fallbackUsed).toBe(true);
    expect(result.immersionMode).toBe(false);
  });

  it('shows a course written in one language in that language, whatever it is', () => {
    const translations = [makeTranslation('zh')];
    const result = selector.select({ ...BASE_INPUT, translations });

    expect(result.translation?.translationLanguage).toBe('zh');
    expect(result.fallbackUsed).toBe(true);
  });

  it('returns immersionMode=true when no translations at all', () => {
    const result = selector.select({ ...BASE_INPUT, translations: [] });

    expect(result.translation).toBeNull();
    expect(result.fallbackUsed).toBe(false);
    expect(result.immersionMode).toBe(true);
  });

  it('does not treat empty knownLanguages array as an error', () => {
    const translations = [makeTranslation('en')];
    const result = selector.select({
      ...BASE_INPUT,
      studentKnownLanguages: [],
      translations,
    });

    // Native (ru) absent → known (none) → the original → found
    expect(result.translation?.translationLanguage).toBe('en');
    expect(result.fallbackUsed).toBe(true);
  });
});

describe('pickTranslation — the material language (plan 100, step 3)', () => {
  const t = (language: string, iso: string) => ({
    translationLanguage: language,
    createdAt: new Date(iso),
  });
  const translations = [t('en', '2026-01-01'), t('ru', '2026-02-01')];

  it("takes the material's language before the translation written first", () => {
    expect(pickTranslation(translations, 'uk', [], 'ru')).toEqual({
      translation: translations[1],
      fallbackUsed: true,
    });
  });

  it('keeps the learner and their known languages ahead of it', () => {
    expect(pickTranslation(translations, 'en', [], 'ru').translation).toBe(translations[0]);
    expect(pickTranslation(translations, 'uk', ['en'], 'ru').translation).toBe(translations[0]);
  });

  it('falls back to the translation written first when the material language is missing too', () => {
    expect(pickTranslation(translations, 'uk', [], 'nb').translation).toBe(translations[0]);
  });
});
