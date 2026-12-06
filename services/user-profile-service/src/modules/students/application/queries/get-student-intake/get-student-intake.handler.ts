import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProfileNotFoundException } from '../../../../profiles/domain/exceptions/profile-not-found.exception.js';
import type { IProfileRepository } from '../../../../profiles/domain/repositories/profile.repository.interface.js';
import { PROFILE_REPOSITORY } from '../../../../profiles/domain/repositories/profile.repository.interface.js';
import type { IStudentProfileRepository } from '../../../domain/repositories/student-profile.repository.interface.js';
import { STUDENT_PROFILE_REPOSITORY } from '../../../domain/repositories/student-profile.repository.interface.js';
import type { StudentIntakeDto } from '../../dto/student-intake.dto.js';
import { GetStudentIntakeQuery } from './get-student-intake.query.js';

/**
 * The questionnaire as saved. A learner without a student part reads an empty one with
 * `onboardingCompletedAt: null`, not 404 — the clients open onboarding on that mark alone
 * (a student part started by a VoxOrd preference is no sign of onboarding).
 */
@QueryHandler(GetStudentIntakeQuery)
export class GetStudentIntakeHandler implements IQueryHandler<GetStudentIntakeQuery> {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profileRepository: IProfileRepository,
    @Inject(STUDENT_PROFILE_REPOSITORY)
    private readonly studentProfileRepository: IStudentProfileRepository,
  ) {}

  async execute(query: GetStudentIntakeQuery): Promise<StudentIntakeDto> {
    const profile = await this.profileRepository.findByUserId(query.userId);
    if (!profile) throw new ProfileNotFoundException(query.userId);

    const student = await this.studentProfileRepository.findByProfileId(profile.id);
    return {
      onboardingCompletedAt: student?.onboardingCompletedAt?.toISOString() ?? null,
      displayName: profile.displayName,
      uiLocale: profile.uiLocale,
      explanationLanguage: profile.explanationLanguage ?? null,
      nativeLanguage: student?.nativeLanguage ?? null,
      languages: (student?.targetLanguages ?? []).map((l) => {
        const goals = (l.goals ?? []).map((g) => ({
          goal: g.goal,
          goalDetail: g.goalDetail ?? null,
          goalNote: g.goalNote ?? null,
        }));
        return {
          code: l.languageCode,
          level: l.level ?? null,
          goals,
          goal: goals[0]?.goal ?? null,
          goalDetail: goals[0]?.goalDetail ?? null,
          goalNote: goals[0]?.goalNote ?? null,
          deadline: l.deadline ?? null,
        };
      }),
      languagesOfInterest: profile.languagesOfInterest,
      interests: student?.interests ?? [],
      extraInterests: student?.extraInterests ?? [],
      interestNote: student?.interestNote ?? null,
      interestNoteExtra: student?.interestNoteExtra ?? false,
      dailyGoalMin: student?.dailyGoalMin ?? null,
    };
  }
}
