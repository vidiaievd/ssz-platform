jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { UserDataExportPrismaReader } from './user-data-export.prisma.reader.js';

const at = new Date('2026-11-01T10:00:00Z');

function setup(
  profile: unknown,
  placement: unknown[] = [],
  emailIndex: unknown = null,
) {
  const prisma = {
    profile: { findUnique: jest.fn().mockResolvedValue(profile) },
    placementResult: { findMany: jest.fn().mockResolvedValue(placement) },
    userEmailIndex: { findUnique: jest.fn().mockResolvedValue(emailIndex) },
  };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('answers empty sections for a user never seen', async () => {
    const { reader } = setup(null);

    const content = await reader.read('u1');

    expect(content.assets).toEqual([]);
    for (const rows of Object.values(content.sections))
      expect(rows).toEqual([]);
    expect(Object.keys(content.sections).sort()).toEqual(
      [
        'emailIndex',
        'placementResults',
        'profile',
        'studentProfile',
        'teachingProfile',
        'tutorProfile',
      ].sort(),
    );
  });

  it('reads the profile with its parts, placement and the e-mail row — without row ids', async () => {
    const { prisma, reader } = setup(
      {
        id: 'p1',
        userId: 'u1',
        displayName: 'Ola',
        firstName: 'Ola',
        lastName: null,
        avatarUrl: null,
        bio: null,
        timezone: 'Europe/Oslo',
        uiLocale: 'nb',
        explanationLanguage: 'uk',
        dateOfBirth: null,
        languagesOfInterest: ['nb'],
        guardianAccountId: null,
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
        studentProfile: {
          id: 'sp1',
          profileId: 'p1',
          nativeLanguage: 'uk',
          dailyGoalMin: 15,
          translationLanguage: 'uk',
          interests: ['technology'],
          extraInterests: ['nature'],
          interestNote: 'fjellturer',
          interestNoteExtra: false,
          onboardingCompletedAt: at,
          targetLanguages: [
            {
              id: 't1',
              studentProfileId: 'sp1',
              languageCode: 'nb',
              level: 'A2',
              goal: 'exam',
              goalDetail: 'norskproven_b1_b2',
              goalNote: null,
              extraGoals: [{ goal: 'work', goalDetail: 'it' }],
              deadline: new Date('2027-05-18T00:00:00Z'),
              createdAt: at,
            },
          ],
          createdAt: at,
          updatedAt: at,
        },
        tutorProfile: {
          id: 'tp1',
          hourlyRate: { toString: () => '450.00' },
          yearsOfExperience: 3,
          teachingLanguages: [
            {
              id: 'x',
              languageCode: 'nb',
              proficiency: 'NATIVE',
              createdAt: at,
            },
          ],
          createdAt: at,
          updatedAt: at,
        },
        teachingProfile: null,
      },
      [
        {
          id: 'pr1',
          userId: 'u1',
          language: 'nb',
          cefrLevel: 'A2',
          score: 61,
          scope: 'platform',
          membershipId: null,
          sourceLabel: 'test',
          takenAt: at,
          createdAt: at,
        },
      ],
      {
        userId: 'u1',
        email: 'ola@example.com',
        roles: ['student'],
        updatedAt: at,
      },
    );

    const { sections } = await reader.read('u1');

    expect(prisma.profile.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
    expect(prisma.placementResult.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
    expect(sections.profile).toEqual([
      expect.objectContaining({
        displayName: 'Ola',
        uiLocale: 'nb',
        explanationLanguage: 'uk',
      }),
    ]);
    expect(sections.studentProfile).toEqual([
      expect.objectContaining({
        nativeLanguage: 'uk',
        // The questionnaire (plan 97, step 7) travels with the student part
        interests: ['technology'],
        extraInterests: ['nature'],
        interestNote: 'fjellturer',
        interestNoteExtra: false,
        onboardingCompletedAt: at,
        targetLanguages: [
          {
            languageCode: 'nb',
            level: 'A2',
            goal: 'exam',
            goalDetail: 'norskproven_b1_b2',
            goalNote: null,
            // Extra goals beside the main one (plan 91, П-22)
            extraGoals: [{ goal: 'work', goalDetail: 'it' }],
            deadline: '2027-05-18',
            createdAt: at,
          },
        ],
      }),
    ]);
    expect(sections.tutorProfile).toEqual([
      expect.objectContaining({ hourlyRate: '450.00' }),
    ]);
    expect(sections.teachingProfile).toEqual([]);
    expect(sections.placementResults).toEqual([
      expect.objectContaining({ cefrLevel: 'A2', score: 61 }),
    ]);
    expect(sections.emailIndex).toEqual([
      { email: 'ola@example.com', roles: ['student'], updatedAt: at },
    ]);
    const text = JSON.stringify(sections);
    for (const id of ['"p1"', '"sp1"', '"t1"', '"tp1"', '"pr1"'])
      expect(text).not.toContain(id);
  });
});
