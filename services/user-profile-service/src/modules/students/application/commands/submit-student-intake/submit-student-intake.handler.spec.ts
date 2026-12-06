import { Profile } from '../../../../profiles/domain/entities/profile.entity.js';
import { ProfileNotFoundException } from '../../../../profiles/domain/exceptions/profile-not-found.exception.js';
import { StudentProfile } from '../../../domain/entities/student-profile.entity.js';
import { StudentIntakeInvalidException } from '../../../domain/exceptions/student-intake-invalid.exception.js';
import type { StudentIntakeAnswers } from '../../../domain/intake/student-intake.js';
import { GetStudentIntakeHandler } from '../../queries/get-student-intake/get-student-intake.handler.js';
import { GetStudentIntakeQuery } from '../../queries/get-student-intake/get-student-intake.query.js';
import { SubmitStudentIntakeCommand } from './submit-student-intake.command.js';
import { SubmitStudentIntakeHandler } from './submit-student-intake.handler.js';

const at = new Date('2026-01-01T00:00:00Z');

const baseProfile = () =>
  Profile.rehydrate({
    id: 'p1',
    userId: 'u1',
    displayName: 'olena@example.com',
    uiLocale: 'ru',
    createdAt: at,
    updatedAt: at,
  });

function setup(opts: { profile?: Profile | null; student?: StudentProfile | null } = {}) {
  let profile: Profile | null = opts.profile === undefined ? baseProfile() : opts.profile;
  let student: StudentProfile | null = opts.student ?? null;
  const profiles = { findByUserId: jest.fn(async () => profile) };
  const students = { findByProfileId: jest.fn(async () => student) };
  const writer = {
    save: jest.fn(async (p: Profile, s: StudentProfile) => {
      profile = p;
      student = s;
    }),
  };
  const published: unknown[] = [];
  const publisher = { publish: jest.fn(async (e: unknown) => void published.push(e)) };
  return {
    writer,
    published,
    submit: new SubmitStudentIntakeHandler(profiles as never, students as never, writer as never, publisher as never),
    get: new GetStudentIntakeHandler(profiles as never, students as never),
    stored: () => student,
  };
}

const answers = (over: Partial<StudentIntakeAnswers> = {}): StudentIntakeAnswers => ({
  displayName: 'Olena',
  uiLocale: 'ru',
  explanationLanguage: 'uk',
  nativeLanguage: 'uk',
  languages: [
    {
      code: 'nb',
      level: 'A2',
      goals: [{ goal: 'exam', goalDetail: 'norskproven_a2_b1' }, { goal: 'life' }],
      deadline: '2027-05-18',
    },
    { code: 'en', level: null, goals: [{ goal: 'work', goalDetail: 'it' }] },
  ],
  languagesOfInterest: ['de'],
  interests: ['technology', 'travel', 'news'],
  extraInterests: ['nature'],
  interestNote: 'fjellturer',
  interestNoteExtra: true,
  dailyGoalMin: 20,
  ...over,
});

describe('student intake (plan 97, step 7)', () => {
  it('reads an empty questionnaire, not 404, for a learner who never answered it', async () => {
    const { get } = setup();
    await expect(get.execute(new GetStudentIntakeQuery('u1'))).resolves.toEqual({
      onboardingCompletedAt: null,
      displayName: 'olena@example.com',
      uiLocale: 'ru',
      explanationLanguage: null,
      nativeLanguage: null,
      languages: [],
      languagesOfInterest: [],
      interests: [],
      extraInterests: [],
      interestNote: null,
      interestNoteExtra: false,
      dailyGoalMin: null,
    });
  });

  it('a student part started by a phone preference is not onboarding', async () => {
    const student = StudentProfile.start({ id: 's1', profileId: 'p1' });
    student.setPreferences({ dailyGoalMin: 10 });
    const { get } = setup({ student });
    const intake = await get.execute(new GetStudentIntakeQuery('u1'));
    expect([intake.onboardingCompletedAt, intake.dailyGoalMin]).toEqual([null, 10]);
  });

  it('saves the whole questionnaire in one write and reads it back', async () => {
    const { submit, get, writer, published } = setup();
    await submit.execute(new SubmitStudentIntakeCommand('u1', answers()));

    expect(writer.save).toHaveBeenCalledTimes(1);
    const intake = await get.execute(new GetStudentIntakeQuery('u1'));
    expect(intake).toEqual({
      onboardingCompletedAt: expect.any(String),
      displayName: 'Olena',
      uiLocale: 'ru',
      explanationLanguage: 'uk',
      nativeLanguage: 'uk',
      languages: [
        {
          code: 'nb',
          level: 'A2',
          goals: [
            { goal: 'exam', goalDetail: 'norskproven_a2_b1', goalNote: null },
            { goal: 'life', goalDetail: null, goalNote: null },
          ],
          // The main goal again, for clients that know one goal only
          goal: 'exam',
          goalDetail: 'norskproven_a2_b1',
          goalNote: null,
          deadline: '2027-05-18',
        },
        {
          code: 'en',
          level: null,
          goals: [{ goal: 'work', goalDetail: 'it', goalNote: null }],
          goal: 'work',
          goalDetail: 'it',
          goalNote: null,
          deadline: null,
        },
      ],
      languagesOfInterest: ['de'],
      interests: ['technology', 'travel', 'news'],
      extraInterests: ['nature'],
      interestNote: 'fjellturer',
      interestNoteExtra: true,
      dailyGoalMin: 20,
    });
    // The display name moved — other services follow it from profile.updated
    expect(published).toEqual([
      expect.objectContaining({
        eventType: 'profile.updated',
        changedFields: expect.arrayContaining(['displayName', 'explanationLanguage']),
      }),
    ]);
  });

  it('answering again replaces the languages and keeps the first onboarding date', async () => {
    const first = new Date('2026-11-01T08:00:00Z');
    const student = StudentProfile.rehydrate({
      id: 's1',
      profileId: 'p1',
      nativeLanguage: 'uk',
      targetLanguages: [{ languageCode: 'de', level: 'A1' }],
      translationLanguage: 'ru',
      onboardingCompletedAt: first,
      createdAt: at,
      updatedAt: at,
    });
    const { submit, stored } = setup({ student });

    await submit.execute(
      new SubmitStudentIntakeCommand(
        'u1',
        answers({
          languages: [{ code: 'nb', level: 'B1', goals: [{ goal: 'life' }] }],
          interests: [],
          extraInterests: [],
          interestNote: null,
        }),
      ),
    );

    const saved = stored()!;
    expect(saved.onboardingCompletedAt).toEqual(first);
    expect(saved.targetLanguages.map((l) => l.languageCode)).toEqual(['nb']);
    expect([saved.interests, saved.extraInterests, saved.interestNote, saved.interestNoteExtra]).toEqual([
      [],
      [],
      undefined,
      false,
    ]);
    // A preference the questionnaire does not ask stays
    expect(saved.translationLanguage).toBe('ru');
  });

  it('refuses a broken answer before reading or writing anything', async () => {
    const { submit, writer } = setup();
    const refused = submit.execute(
      new SubmitStudentIntakeCommand('u1', answers({ languages: [{ code: 'nb', level: 'A2', goals: [{ goal: 'exam' }] }] })),
    );
    await expect(refused).rejects.toBeInstanceOf(StudentIntakeInvalidException);
    await expect(refused).rejects.toMatchObject({
      problem: { code: 'GOAL_DETAIL_REQUIRED', field: 'languages[0].goals[0].goalDetail' },
    });
    expect(writer.save).not.toHaveBeenCalled();
  });

  it('answers 404 without a base profile', async () => {
    const { submit } = setup({ profile: null });
    await expect(submit.execute(new SubmitStudentIntakeCommand('u1', answers()))).rejects.toBeInstanceOf(
      ProfileNotFoundException,
    );
  });
});
