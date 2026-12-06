import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * The same rows `UserDataPrismaEraser` deletes: the profile with its student / tutor / teaching
 * parts (soft-deleted too — the row is the data), placement results and the e-mail index row.
 * Row ids are left out: nothing else in the archive joins on them.
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const [profile, placement, emailIndex] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { userId },
        include: {
          studentProfile: { include: { targetLanguages: true } },
          tutorProfile: { include: { teachingLanguages: true } },
          teachingProfile: { include: { languages: true } },
        },
      }),
      this.prisma.placementResult.findMany({
        where: { userId },
        orderBy: { takenAt: 'asc' },
      }),
      this.prisma.userEmailIndex.findUnique({ where: { userId } }),
    ]);

    return {
      sections: {
        profile: profile
          ? [
              {
                displayName: profile.displayName,
                firstName: profile.firstName,
                lastName: profile.lastName,
                avatarUrl: profile.avatarUrl,
                bio: profile.bio,
                timezone: profile.timezone,
                uiLocale: profile.uiLocale,
                explanationLanguage: profile.explanationLanguage,
                dateOfBirth: profile.dateOfBirth,
                languagesOfInterest: profile.languagesOfInterest,
                guardianAccountId: profile.guardianAccountId,
                createdAt: profile.createdAt,
                updatedAt: profile.updatedAt,
                deletedAt: profile.deletedAt,
              },
            ]
          : [],
        studentProfile: profile?.studentProfile
          ? [
              {
                nativeLanguage: profile.studentProfile.nativeLanguage,
                dailyGoalMin: profile.studentProfile.dailyGoalMin,
                translationLanguage: profile.studentProfile.translationLanguage,
                interests: profile.studentProfile.interests,
                extraInterests: profile.studentProfile.extraInterests,
                interestNote: profile.studentProfile.interestNote,
                interestNoteExtra: profile.studentProfile.interestNoteExtra,
                onboardingCompletedAt:
                  profile.studentProfile.onboardingCompletedAt,
                targetLanguages: profile.studentProfile.targetLanguages.map(
                  (l) => ({
                    languageCode: l.languageCode,
                    level: l.level,
                    goal: l.goal,
                    goalDetail: l.goalDetail,
                    goalNote: l.goalNote,
                    extraGoals: l.extraGoals,
                    deadline: l.deadline?.toISOString().slice(0, 10) ?? null,
                    createdAt: l.createdAt,
                  }),
                ),
                createdAt: profile.studentProfile.createdAt,
                updatedAt: profile.studentProfile.updatedAt,
              },
            ]
          : [],
        tutorProfile: profile?.tutorProfile
          ? [
              {
                hourlyRate: profile.tutorProfile.hourlyRate?.toString() ?? null,
                yearsOfExperience: profile.tutorProfile.yearsOfExperience,
                teachingLanguages: profile.tutorProfile.teachingLanguages.map(
                  (l) => ({
                    languageCode: l.languageCode,
                    proficiency: l.proficiency,
                    createdAt: l.createdAt,
                  }),
                ),
                createdAt: profile.tutorProfile.createdAt,
                updatedAt: profile.tutorProfile.updatedAt,
              },
            ]
          : [],
        teachingProfile: profile?.teachingProfile
          ? [
              {
                languages: profile.teachingProfile.languages.map((l) => ({
                  code: l.code,
                  level: l.level,
                  createdAt: l.createdAt,
                })),
                createdAt: profile.teachingProfile.createdAt,
                updatedAt: profile.teachingProfile.updatedAt,
              },
            ]
          : [],
        placementResults: placement.map((p) => ({
          language: p.language,
          cefrLevel: p.cefrLevel,
          score: p.score,
          scope: p.scope,
          membershipId: p.membershipId,
          sourceLabel: p.sourceLabel,
          takenAt: p.takenAt,
          createdAt: p.createdAt,
        })),
        emailIndex: emailIndex
          ? [
              {
                email: emailIndex.email,
                roles: emailIndex.roles,
                updatedAt: emailIndex.updatedAt,
              },
            ]
          : [],
      },
      assets: [],
    };
  }
}
