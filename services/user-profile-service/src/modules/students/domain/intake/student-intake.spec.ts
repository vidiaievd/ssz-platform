import {
  checkStudentIntake,
  type IntakeLanguageAnswer,
  type StudentIntakeAnswers,
} from './student-intake.js';

const lang = (
  code: string,
  level: string | null,
  ...goals: IntakeLanguageAnswer['goals']
): IntakeLanguageAnswer => ({
  code,
  level,
  goals,
});

const answers = (
  over: Partial<StudentIntakeAnswers> = {},
): StudentIntakeAnswers => ({
  displayName: '  Olena ',
  uiLocale: 'ru',
  explanationLanguage: 'uk',
  nativeLanguage: 'uk',
  languages: [
    {
      ...lang('nb', 'A2', { goal: 'exam', goalDetail: 'norskproven_b1_b2' }),
      deadline: '2027-05-18',
    },
  ],
  dailyGoalMin: 10,
  ...over,
});

const problem = (over: Partial<StudentIntakeAnswers>) => {
  const r = checkStudentIntake(answers(over));
  return r.ok ? null : r.error;
};

describe('checkStudentIntake (plan 97, Р12–Р13; plan 91, П-22 / П-22б)', () => {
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
          goals: [
            {
              goal: 'exam',
              goalDetail: 'norskproven_b1_b2',
              goalNote: undefined,
            },
          ],
          deadline: '2027-05-18',
        },
      ],
      languagesOfInterest: [],
      interests: [],
      extraInterests: [],
      interestNote: undefined,
      interestNoteExtra: false,
      dailyGoalMin: 10,
    });
  });

  it("takes «I don't know» as a null level and A0 as a beginner", () => {
    for (const level of [null, 'A0']) {
      expect(
        problem({ languages: [lang('nb', level, { goal: 'life' })] }),
      ).toBeNull();
    }
    expect(
      problem({ languages: [lang('nb', 'C2', { goal: 'life' })] }),
    ).toEqual({
      code: 'LEVEL_UNKNOWN',
      field: 'languages[0].level',
    });
  });

  it('requires a name, a known interface language and at least one studied language', () => {
    expect(problem({ displayName: '   ' })?.code).toBe('DISPLAY_NAME_REQUIRED');
    expect(problem({ uiLocale: 'de' })?.code).toBe('UI_LOCALE_UNKNOWN');
    expect(problem({ nativeLanguage: 'Ukrainian' })).toEqual({
      code: 'LANGUAGE_CODE_INVALID',
      field: 'nativeLanguage',
    });
    expect(problem({ languages: [] })?.code).toBe('LANGUAGES_REQUIRED');
    expect(
      problem({
        languages: [
          lang('nb', null, { goal: 'life' }),
          lang('nb', 'A1', { goal: 'work', goalDetail: 'it' }),
        ],
      }),
    ).toEqual({ code: 'LANGUAGE_REPEATED', field: 'languages[1].code' });
  });

  it("keeps a main goal and extra ones in the learner's order, each with its own detail", () => {
    const r = checkStudentIntake(
      answers({
        languages: [
          lang(
            'nb',
            'B1',
            { goal: 'work', goalDetail: 'other', goalNote: ' logistikk ' },
            { goal: 'life' },
            { goal: 'exam', goalDetail: 'norskproven_b1_b2' },
          ),
        ],
      }),
    );
    expect(r.ok && r.value.targetLanguages[0].goals).toEqual([
      { goal: 'work', goalDetail: 'other', goalNote: 'logistikk' },
      { goal: 'life', goalDetail: undefined, goalNote: undefined },
      { goal: 'exam', goalDetail: 'norskproven_b1_b2', goalNote: undefined },
    ]);
  });

  it('checks each goal against its language and names the goal that broke it', () => {
    expect(
      problem({
        languages: [
          lang('nb', 'B1', { goal: 'life' }),
          lang('en', 'B1', { goal: 'exam', goalDetail: 'norskproven_c1' }),
        ],
      }),
    ).toEqual({
      code: 'GOAL_DETAIL_UNKNOWN',
      field: 'languages[1].goals[0].goalDetail',
    });
    expect(
      problem({
        languages: [
          lang(
            'nb',
            'B1',
            { goal: 'life' },
            { goal: 'work', goalDetail: 'other' },
          ),
        ],
      }),
    ).toEqual({
      code: 'GOAL_NOTE_REQUIRED',
      field: 'languages[0].goals[1].goalNote',
    });
    expect(
      problem({ languages: [lang('nb', 'B1', { goal: 'hobby' })] }),
    ).toEqual({
      code: 'GOAL_UNKNOWN',
      field: 'languages[0].goals[0].goal',
    });
    expect(problem({ languages: [lang('nb', 'B1')] })).toEqual({
      code: 'GOALS_REQUIRED',
      field: 'languages[0].goals',
    });
    expect(
      problem({
        languages: [lang('nb', 'B1', { goal: 'life' }, { goal: 'life' })],
      }),
    ).toEqual({
      code: 'GOAL_REPEATED',
      field: 'languages[0].goals[1].goal',
    });
  });

  it('refuses a deadline that is not a calendar day', () => {
    for (const deadline of ['2027-02-30', '18.05.2027', '2027-5-1']) {
      expect(
        problem({
          languages: [{ ...lang('nb', 'B1', { goal: 'life' }), deadline }],
        })?.code,
      ).toBe('DEADLINE_INVALID');
    }
  });

  it('drops wished-for languages already studied and repeats', () => {
    const r = checkStudentIntake(
      answers({ languagesOfInterest: ['de', 'nb', 'de', 'es'] }),
    );
    expect(r.ok && r.value.languagesOfInterest).toEqual(['de', 'es']);
  });

  it('takes three main interests with a main own one, extra ones without a limit', () => {
    expect(
      problem({
        interests: ['travel', 'news', 'sport'],
        extraInterests: ['cooking', 'books', 'nature', 'culture'],
      }),
    ).toBeNull();
    expect(
      problem({
        interests: ['travel', 'news', 'sport'],
        interestNote: 'fjell',
      }),
    ).toEqual({
      code: 'INTERESTS_TOO_MANY',
      field: 'interests',
    });
    expect(
      problem({
        interests: ['travel', 'news', 'sport'],
        interestNote: 'fjell',
        interestNoteExtra: true,
      }),
    ).toBeNull();
    expect(
      problem({ interests: ['travel'], extraInterests: ['travel'] }),
    ).toEqual({
      code: 'INTEREST_REPEATED',
      field: 'extraInterests',
    });
    expect(problem({ extraInterests: ['gaming'] })).toEqual({
      code: 'INTERESTS_UNKNOWN',
      field: 'extraInterests',
    });
    expect(problem({ interestNote: 'x'.repeat(41) })?.code).toBe(
      'INTEREST_NOTE_TOO_LONG',
    );
  });

  it('drops repeats and an empty own interest, which is then never extra', () => {
    const r = checkStudentIntake(
      answers({
        interests: ['travel', 'travel'],
        interestNote: '  ',
        interestNoteExtra: true,
      }),
    );
    expect(
      r.ok && [
        r.value.interests,
        r.value.interestNote,
        r.value.interestNoteExtra,
      ],
    ).toEqual([['travel'], undefined, false]);
  });

  it('keeps minutes a day within the preference range', () => {
    expect(problem({ dailyGoalMin: 15 })).toBeNull();
    for (const dailyGoalMin of [0, 241, 7.5])
      expect(problem({ dailyGoalMin })?.code).toBe('DAILY_GOAL_INVALID');
  });
});
