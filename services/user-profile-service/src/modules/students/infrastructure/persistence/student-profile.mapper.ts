import { StudentProfile } from '../../domain/entities/student-profile.entity.js';
import type { CefrLevel } from '../../domain/value-objects/target-language.vo.js';

// Prisma model shape including the related target languages
export type PrismaStudentProfile = {
  id: string;
  profileId: string;
  nativeLanguage: string | null;
  dailyGoalMin: number | null;
  translationLanguage: string | null;
  interests?: string[];
  interestNote?: string | null;
  onboardingCompletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  targetLanguages: Array<{
    id: string;
    studentProfileId: string;
    languageCode: string;
    level: string | null;
    goal?: string | null;
    goalDetail?: string | null;
    goalNote?: string | null;
    deadline?: Date | null;
    createdAt: Date;
  }>;
};

/** A `@db.Date` column comes back as UTC midnight; the domain keeps the calendar day. */
export function calendarDayOf(date: Date | null | undefined): string | undefined {
  return date ? date.toISOString().slice(0, 10) : undefined;
}

export function dateOfCalendarDay(day: string | undefined): Date | null {
  return day ? new Date(`${day}T00:00:00Z`) : null;
}

export class StudentProfileMapper {
  static toDomain(raw: PrismaStudentProfile): StudentProfile {
    return StudentProfile.rehydrate({
      id: raw.id,
      profileId: raw.profileId,
      nativeLanguage: raw.nativeLanguage ?? undefined,
      dailyGoalMin: raw.dailyGoalMin ?? undefined,
      translationLanguage: raw.translationLanguage ?? undefined,
      interests: raw.interests ?? [],
      interestNote: raw.interestNote ?? undefined,
      onboardingCompletedAt: raw.onboardingCompletedAt ?? undefined,
      targetLanguages: raw.targetLanguages.map((l) => ({
        languageCode: l.languageCode,
        level: (l.level ?? undefined) as CefrLevel | undefined,
        goal: l.goal ?? undefined,
        goalDetail: l.goalDetail ?? undefined,
        goalNote: l.goalNote ?? undefined,
        deadline: calendarDayOf(l.deadline),
      })),
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }
}
