import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { StudentProfile } from '../../domain/entities/student-profile.entity.js';
import { IStudentProfileRepository } from '../../domain/repositories/student-profile.repository.interface.js';
import { dateOfCalendarDay, extraGoalsOf, StudentProfileMapper } from './student-profile.mapper.js';

const INCLUDE_LANGUAGES = { targetLanguages: true } as const;

@Injectable()
export class StudentProfilePrismaRepository implements IStudentProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByProfileId(profileId: string): Promise<StudentProfile | null> {
    const raw = await (this.prisma as any).studentProfile.findUnique({
      where: { profileId },
      include: INCLUDE_LANGUAGES,
    });
    return raw ? StudentProfileMapper.toDomain(raw) : null;
  }

  async save(studentProfile: StudentProfile): Promise<void> {
    await (this.prisma as any).$transaction((tx: unknown) =>
      writeStudentProfile(tx, studentProfile),
    );
  }
}

/** Upserts the student part and replaces its languages. Run it inside a transaction. */
export async function writeStudentProfile(
  tx: unknown,
  studentProfile: StudentProfile,
): Promise<void> {
  const db = tx as any;
  const fields = {
    nativeLanguage: studentProfile.nativeLanguage ?? null,
    dailyGoalMin: studentProfile.dailyGoalMin ?? null,
    translationLanguage: studentProfile.translationLanguage ?? null,
    interests: studentProfile.interests,
    extraInterests: studentProfile.extraInterests,
    interestNote: studentProfile.interestNote ?? null,
    interestNoteExtra: studentProfile.interestNoteExtra,
    onboardingCompletedAt: studentProfile.onboardingCompletedAt ?? null,
  };
  await db.studentProfile.upsert({
    where: { id: studentProfile.id },
    create: {
      id: studentProfile.id,
      profileId: studentProfile.profileId,
      ...fields,
    },
    update: fields,
  });

  // Replace target languages — delete existing, re-insert current set
  await db.studentTargetLanguage.deleteMany({
    where: { studentProfileId: studentProfile.id },
  });
  const langs = studentProfile.targetLanguages;
  if (langs.length > 0) {
    await db.studentTargetLanguage.createMany({
      data: langs.map((l) => ({
        studentProfileId: studentProfile.id,
        languageCode: l.languageCode,
        level: l.level ?? null,
        goal: l.goals?.[0]?.goal ?? null,
        goalDetail: l.goals?.[0]?.goalDetail ?? null,
        goalNote: l.goals?.[0]?.goalNote ?? null,
        extraGoals: extraGoalsOf(l.goals),
        deadline: dateOfCalendarDay(l.deadline),
      })),
    });
  }
}
