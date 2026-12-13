import { StudentProfile } from '../../domain/entities/student-profile.entity.js';
import type { CefrLevel, LanguageGoal } from '../../domain/value-objects/target-language.vo.js';

// Prisma model shape including the related target languages
export type PrismaStudentProfile = {
  id: string;
  profileId: string;
  nativeLanguage: string | null;
  dailyGoalMin: number | null;
  translationLanguage: string | null;
  interests?: string[];
  extraInterests?: string[];
  interestNote?: string | null;
  interestNoteExtra?: boolean;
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
    extraGoals?: unknown;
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

/** The main goal from its columns, then the extra ones from `extra_goals` (plan 91, П-22). */
export function goalsOf(row: {
  goal?: string | null;
  goalDetail?: string | null;
  goalNote?: string | null;
  extraGoals?: unknown;
}): LanguageGoal[] {
  if (!row.goal) return [];
  const main: LanguageGoal = {
    goal: row.goal,
    goalDetail: row.goalDetail ?? undefined,
    goalNote: row.goalNote ?? undefined,
  };
  const extra = Array.isArray(row.extraGoals) ? row.extraGoals : [];
  return [
    main,
    ...extra
      .filter((g): g is Record<string, unknown> => typeof g === 'object' && g !== null && typeof g.goal === 'string')
      .map((g) => ({
        goal: g.goal as string,
        goalDetail: typeof g.goalDetail === 'string' ? g.goalDetail : undefined,
        goalNote: typeof g.goalNote === 'string' ? g.goalNote : undefined,
      })),
  ];
}

/** The `extra_goals` value of a language: every goal after the main one, without empty fields. */
export function extraGoalsOf(goals: readonly LanguageGoal[] | undefined): Array<Record<string, string>> {
  return (goals ?? []).slice(1).map((g) => ({
    goal: g.goal,
    ...(g.goalDetail ? { goalDetail: g.goalDetail } : {}),
    ...(g.goalNote ? { goalNote: g.goalNote } : {}),
  }));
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
      extraInterests: raw.extraInterests ?? [],
      interestNote: raw.interestNote ?? undefined,
      interestNoteExtra: raw.interestNoteExtra ?? false,
      onboardingCompletedAt: raw.onboardingCompletedAt ?? undefined,
      targetLanguages: raw.targetLanguages.map((l) => ({
        languageCode: l.languageCode,
        level: (l.level ?? undefined) as CefrLevel | undefined,
        goals: goalsOf(l),
        deadline: calendarDayOf(l.deadline),
      })),
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }
}
