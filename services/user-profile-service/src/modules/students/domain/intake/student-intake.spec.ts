import { checkStudentIntake, type StudentIntakeAnswers } from './student-intake.js';

const answers = (over: Partial<StudentIntakeAnswers> = {}): StudentIntakeAnswers => ({
  displayName: '  Olena ',
  uiLocale: 'ru',
  explanationLanguage: 'uk',
  nativeLanguage: 'uk',
  languages: [{ code: 'nb', level: 'A2', goal: 'exam', goalDetail: 'norskproven_b1_b2', deadline: '2027-05-18' }],
  dailyGoalMin: 10,
  ...over,
});

const problem = (over: Partial<StudentIntakeAnswers>) => {
  const r = checkStudentIntake(answers(over));
  return r.ok ? null : r.error;
};

describe('checkStudentIntake (plan 97, Р12–Р13)', () => {
  it('keeps a full answer, trimmed, with optional parts left out', () => {
    const r = checkStudentIntake(answers());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toEqual({
      displayName: 'Olena',
      uiLocale: 'ru',
      explanationLanguage: 'uk',
      nativeLanguage: 'uk',
      targetLanguages: [
        {
          languageCode: 'nb',
          level: 'A2',
          goal: 'exam',
          goalDetail: 'norskproven_b1_b2',
          goalNote: undefined,
          deadline: '2027-05-18',
        },
      ],
      languagesOfInterest: [],
      interests: [],
      interestNote: undefined,
      dailyGoalMin: 10,
    });
  });

  it('takes «I don\'t know» as a null level and A0 as a beginner', () => {
    for (const level of [null, 'A0']) {
      expect(problem({ languages: [{ code: 'nb', level, goal: 'life' }] })).toBeNull();
    }
    expect(problem({ languages: [{ code: 'nb', level: 'C2', goal: 'life' }] })).toEqual({
      code: 'LEVEL_UNKNOWN',
      field: 'languages[0].level',
    });
  });

  it('requires a name, a known interface language and at least one studied language', () => {
    expect(problem({ displayName: '   ' })?.code).toBe('DISPLAY_NAME_REQUIRED');
    expect(problem({ uiLocale: 'de' })?.code).toBe('UI_LOCALE_UNKNOWN');
    expect(problem({ nativeLanguage: 'Ukrainian' })).toEqual({ code: 'LANGUAGE_CODE_INVALID', field: 'nativeLanguage' });
    expect(problem({ languages: [] })?.code).toBe('LANGUAGES_REQUIRED');
    expect(
      problem({
        languages: [
          { code: 'nb', level: null, goal: 'life' },
          { code: 'nb', level: 'A1', goal: 'work', goalDetail: 'it' },
        ],
      }),
    ).toEqual({ code: 'LANGUAGE_REPEATED', field: 'languages[1].code' });
  });

  it('checks each goal against its language and names the answer that broke it', () => {
    expect(
      problem({
        languages: [
          { code: 'nb', level: 'B1', goal: 'life' },
          { code: 'en', level: 'B1', goal: 'exam', goalDetail: 'norskproven_c1' },
        ],
      }),
    ).toEqual({ code: 'GOAL_DETAIL_UNKNOWN', field: 'languages[1].goalDetail' });
    expect(problem({ languages: [{ code: 'nb', level: 'B1', goal: 'work', goalDetail: 'other' }] })).toEqual({
      code: 'GOAL_NOTE_REQUIRED',
      field: 'languages[0].goalNote',
    });
    expect(problem({ languages: [{ code: 'nb', level: 'B1', goal: 'hobby' }] })).toEqual({
      code: 'GOAL_UNKNOWN',
      field: 'languages[0].goal',
    });
  });

  it('keeps the note of an other field, trimmed', () => {
    const r = checkStudentIntake(
      answers({ languages: [{ code: 'nb', level: 'B1', goal: 'work', goalDetail: 'other', goalNote: ' logistikk ' }] }),
    );
    expect(r.ok && r.value.targetLanguages[0].goalNote).toBe('logistikk');
  });

  it('refuses a deadline that is not a calendar day', () => {
    for (const deadline of ['2027-02-30', '18.05.2027', '2027-5-1']) {
      expect(problem({ languages: [{ code: 'nb', level: 'B1', goal: 'life', deadline }] })?.code).toBe('DEADLINE_INVALID');
    }
  });

  it('drops wished-for languages already studied and repeats', () => {
    const r = checkStudentIntake(answers({ languagesOfInterest: ['de', 'nb', 'de', 'es'] }));
    expect(r.ok && r.value.languagesOfInterest).toEqual(['de', 'es']);
  });

  it('takes up to five interests together with the own one', () => {
    expect(problem({ interests: ['travel', 'news', 'sport', 'cooking', 'books'] })).toBeNull();
    expect(problem({ interests: ['travel', 'news', 'sport', 'cooking', 'books'], interestNote: 'fjell' })?.code).toBe(
      'INTERESTS_TOO_MANY',
    );
    expect(problem({ interests: ['gaming'] })?.code).toBe('INTERESTS_UNKNOWN');
    expect(problem({ interestNote: 'x'.repeat(41) })?.code).toBe('INTEREST_NOTE_TOO_LONG');
    const r = checkStudentIntake(answers({ interests: ['travel', 'travel'], interestNote: '  ' }));
    expect(r.ok && [r.value.interests, r.value.interestNote]).toEqual([['travel'], undefined]);
  });

  it('keeps minutes a day within the preference range', () => {
    expect(problem({ dailyGoalMin: 15 })).toBeNull();
    for (const dailyGoalMin of [0, 241, 7.5]) expect(problem({ dailyGoalMin })?.code).toBe('DAILY_GOAL_INVALID');
  });
});
