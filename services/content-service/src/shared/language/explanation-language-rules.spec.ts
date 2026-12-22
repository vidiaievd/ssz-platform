import {
  chooseCourseLanguage,
  chooseExerciseLanguage,
  guessTextLanguage,
  normalizeLanguageCode,
} from './explanation-language-rules.js';

describe('guessTextLanguage', () => {
  it.each([
    ['Виберіть правильне слово.', 'uk', true],
    ['Выберите подходящее слово для каждого предложения.', 'ru', true],
    // No і / ї / є / ґ and no ы / э / ъ / ё: Russian on a guess (A0-3).
    ['Виконайте вправу.', 'ru', false],
    ['Fyll ut bøyingen.', 'nb', true],
    ['Sorter substantivene etter kjønn.', 'nb', true],
    ['Er påstandene riktige eller gale? Svar ut fra teksten.', 'nb', true],
    ['Choose the correct greeting.', 'en', true],
    ['Complete the exercise.', 'en', true],
    ['Listen to the dialogue and answer the questions.', 'en', true],
    // A Russian instruction quoting Norwegian words is Russian.
    ['Вставьте нужный союз (at / om) или вопросительное слово (hvor / når).', 'ru', true],
  ])('%s → %s', (text, language, sure) => {
    expect(guessTextLanguage(text)).toEqual({ language, sure });
  });

  it('treats a Latin text with no instruction word as a guess', () => {
    expect(guessTextLanguage('Hmm')).toEqual({ language: 'en', sure: false });
    expect(guessTextLanguage('Blåbær')).toEqual({ language: 'nb', sure: false });
  });
});

describe('normalizeLanguageCode', () => {
  it('reads the stray ua as uk', () => {
    expect(normalizeLanguageCode('ua')).toBe('uk');
    expect(normalizeLanguageCode(' RU ')).toBe('ru');
  });
});

describe('chooseCourseLanguage', () => {
  it('takes the most frequent language', () => {
    const choice = chooseCourseLanguage({ ru: 927, en: 1, uk: 1, nb: 11 }, 'nb', null);

    expect(choice).toMatchObject({ language: 'ru', basis: 'votes', disputed: false });
    expect(choice.counted).toEqual({ ru: 927, en: 1, uk: 1 });
  });

  it('does not count the taught language while there is another (A0-1)', () => {
    // norsk-uttale: Norwegian instructions, Russian and Ukrainian lesson variants.
    const choice = chooseCourseLanguage({ nb: 153, ru: 31, uk: 31 }, 'nb', null);

    expect(choice).toMatchObject({ language: 'uk', basis: 'tie' });
  });

  it('marks as disputed a course whose dropped taught votes outnumber the winner', () => {
    const choice = chooseCourseLanguage({ nb: 40, ru: 1 }, 'nb', null);

    expect(choice).toMatchObject({ language: 'ru', disputed: true });
  });

  it('keeps the taught language when it is the only one', () => {
    expect(chooseCourseLanguage({ nb: 12 }, 'nb', null)).toMatchObject({
      language: 'nb',
      basis: 'votes',
    });
  });

  it('breaks a tie and an empty tree by the school, else uk (A0-2)', () => {
    expect(chooseCourseLanguage({ ru: 2, en: 2 }, 'nb', 'en')).toMatchObject({
      language: 'en',
      basis: 'tie',
    });
    expect(chooseCourseLanguage({}, 'nb', null)).toMatchObject({ language: 'uk', basis: 'none' });
    expect(chooseCourseLanguage({}, 'nb', 'ru')).toMatchObject({ language: 'ru', basis: 'none' });
    // A school language outside the list is no answer.
    expect(chooseCourseLanguage({}, 'nb', 'de')).toMatchObject({ language: 'uk', basis: 'none' });
  });

  it('counts ua as uk and ignores codes outside the list', () => {
    const choice = chooseCourseLanguage({ ua: 1, uk: 1, ru: 1, de: 9 }, 'nb', null);

    expect(choice).toMatchObject({ language: 'uk', basis: 'votes' });
  });
});

describe('chooseExerciseLanguage', () => {
  const at = (iso: string) => new Date(iso);

  it('takes the only instruction', () => {
    expect(
      chooseExerciseLanguage([{ language: 'nb', createdAt: at('2026-01-01') }], ['ru'], null),
    ).toEqual({
      language: 'nb',
      basis: 'single_instruction',
    });
  });

  it('takes the course when it has no instruction', () => {
    expect(chooseExerciseLanguage([], ['ru'], null)).toEqual({ language: 'ru', basis: 'course' });
  });

  it('takes the course when its language is among several instructions', () => {
    const rows = [
      { language: 'en', createdAt: at('2026-01-01') },
      { language: 'ru', createdAt: at('2026-02-01') },
    ];

    expect(chooseExerciseLanguage(rows, ['ru'], null)).toEqual({ language: 'ru', basis: 'course' });
  });

  it('takes the earliest instruction when the course language is not among them', () => {
    const rows = [
      { language: 'uk', createdAt: at('2026-03-01') },
      { language: 'en', createdAt: at('2026-01-01') },
    ];

    expect(chooseExerciseLanguage(rows, ['ru'], null)).toEqual({
      language: 'en',
      basis: 'earliest_instruction',
    });
  });

  it('falls back to the school, else uk, outside any course', () => {
    expect(chooseExerciseLanguage([], [], null)).toEqual({ language: 'uk', basis: 'default' });
    expect(chooseExerciseLanguage([], [], 'ru')).toEqual({ language: 'ru', basis: 'default' });
  });
});
