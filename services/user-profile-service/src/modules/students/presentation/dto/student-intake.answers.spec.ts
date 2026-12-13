import { answersFromRequest } from './student-intake.answers.js';
import type { StudentIntakeRequestDto } from './student-intake.request.dto.js';

const request = (
  over: Partial<StudentIntakeRequestDto> = {},
): StudentIntakeRequestDto =>
  ({
    displayName: 'Olena',
    uiLocale: 'uk',
    explanationLanguage: 'uk',
    nativeLanguage: 'uk',
    languages: [],
    dailyGoalMin: 10,
    ...over,
  }) as StudentIntakeRequestDto;

describe('answersFromRequest (plan 91, П-22 / П-22б)', () => {
  it('takes goals and both sides of interests as sent', () => {
    const answers = answersFromRequest(
      request({
        languages: [
          {
            code: 'nb',
            level: 'B1',
            goals: [{ goal: 'work', goalDetail: 'it' }, { goal: 'life' }],
            deadline: null,
          },
        ],
        interests: ['travel', 'news', 'sport'],
        extraInterests: ['books'],
        interestNote: 'fjell',
        interestNoteExtra: true,
      }),
    );
    expect(answers.languages[0].goals).toEqual([
      { goal: 'work', goalDetail: 'it', goalNote: null },
      { goal: 'life', goalDetail: null, goalNote: null },
    ]);
    expect([
      answers.interests,
      answers.extraInterests,
      answers.interestNoteExtra,
    ]).toEqual([['travel', 'news', 'sport'], ['books'], true]);
  });

  it('reads the form of an older client: one goal is the main one, five interests split in their order', () => {
    const answers = answersFromRequest(
      request({
        languages: [
          {
            code: 'nb',
            level: 'B1',
            goal: 'exam',
            goalDetail: 'norskproven_b1_b2',
            goalNote: null,
          },
        ],
        interests: ['travel', 'news', 'sport', 'books'],
        interestNote: 'fjell',
      }),
    );
    expect(answers.languages[0].goals).toEqual([
      { goal: 'exam', goalDetail: 'norskproven_b1_b2', goalNote: null },
    ]);
    expect([
      answers.interests,
      answers.extraInterests,
      answers.interestNoteExtra,
    ]).toEqual([['travel', 'news', 'sport'], ['books'], true]);
  });

  it("an older client's own interest stays main while there is room", () => {
    const answers = answersFromRequest(
      request({ interests: ['travel'], interestNote: 'fjell' }),
    );
    expect([
      answers.interests,
      answers.extraInterests,
      answers.interestNoteExtra,
    ]).toEqual([['travel'], [], false]);
  });

  it('a language without any goal is passed on empty — the rules answer GOALS_REQUIRED', () => {
    const answers = answersFromRequest(
      request({ languages: [{ code: 'nb', level: null }] as never }),
    );
    expect(answers.languages[0].goals).toEqual([]);
  });
});
