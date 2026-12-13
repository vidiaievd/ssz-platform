import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';
import { ProfileNotFoundException } from '../../../../profiles/domain/exceptions/profile-not-found.exception.js';
import type { IProfileRepository } from '../../../../profiles/domain/repositories/profile.repository.interface.js';
import { PROFILE_REPOSITORY } from '../../../../profiles/domain/repositories/profile.repository.interface.js';
import type { IEventPublisher } from '../../../../../shared/application/ports/event-publisher.interface.js';
import { EVENT_PUBLISHER } from '../../../../../shared/application/ports/event-publisher.interface.js';
import { StudentProfile } from '../../../domain/entities/student-profile.entity.js';
import { StudentIntakeInvalidException } from '../../../domain/exceptions/student-intake-invalid.exception.js';
import { checkStudentIntake } from '../../../domain/intake/student-intake.js';
import type { IStudentProfileRepository } from '../../../domain/repositories/student-profile.repository.interface.js';
import { STUDENT_PROFILE_REPOSITORY } from '../../../domain/repositories/student-profile.repository.interface.js';
import type { IStudentIntakeWriter } from '../../ports/student-intake.writer.js';
import { STUDENT_INTAKE_WRITER } from '../../ports/student-intake.writer.js';
import { SubmitStudentIntakeCommand } from './submit-student-intake.command.js';

/**
 * Saves the whole onboarding questionnaire (plan 97, step 7). Idempotent: the same answers again
 * change nothing but `updatedAt`. Starts the student part when the learner has none (a learner
 * who never saved a preference). The profile's `profile.updated` goes out after the commit, as
 * from `PATCH profiles/me` — other services keep the display name in step from it.
 */
@CommandHandler(SubmitStudentIntakeCommand)
export class SubmitStudentIntakeHandler implements ICommandHandler<SubmitStudentIntakeCommand> {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profileRepository: IProfileRepository,
    @Inject(STUDENT_PROFILE_REPOSITORY)
    private readonly studentProfileRepository: IStudentProfileRepository,
    @Inject(STUDENT_INTAKE_WRITER)
    private readonly writer: IStudentIntakeWriter,
    @Inject(EVENT_PUBLISHER)
    private readonly eventPublisher: IEventPublisher,
  ) {}

  async execute(command: SubmitStudentIntakeCommand): Promise<void> {
    const checked = checkStudentIntake(command.answers);
    if (!checked.ok) throw new StudentIntakeInvalidException(checked.error);
    const intake = checked.value;

    const profile = await this.profileRepository.findByUserId(command.userId);
    if (!profile) throw new ProfileNotFoundException(command.userId);

    const studentProfile =
      (await this.studentProfileRepository.findByProfileId(profile.id)) ??
      StudentProfile.start({ id: randomUUID(), profileId: profile.id });

    profile.updateBasicInfo(
      {
        displayName: intake.displayName,
        uiLocale: intake.uiLocale,
        explanationLanguage: intake.explanationLanguage,
        languagesOfInterest: intake.languagesOfInterest,
      },
      randomUUID(),
    );
    studentProfile.answerIntake({
      nativeLanguage: intake.nativeLanguage,
      targetLanguages: intake.targetLanguages,
      interests: intake.interests,
      extraInterests: intake.extraInterests,
      interestNote: intake.interestNote,
      interestNoteExtra: intake.interestNoteExtra,
      dailyGoalMin: intake.dailyGoalMin,
    });

    await this.writer.save(profile, studentProfile);

    for (const event of profile.getDomainEvents()) {
      await this.eventPublisher.publish(event);
    }
    profile.clearDomainEvents();
  }
}
