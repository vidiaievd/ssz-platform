import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { PROFILE_REPOSITORY } from '../profiles/domain/repositories/profile.repository.interface.js';
import { ProfilePrismaRepository } from '../profiles/infrastructure/persistence/profile.prisma.repository.js';
import { SubmitStudentIntakeHandler } from './application/commands/submit-student-intake/submit-student-intake.handler.js';
import { GetStudentIntakeHandler } from './application/queries/get-student-intake/get-student-intake.handler.js';
import { STUDENT_INTAKE_WRITER } from './application/ports/student-intake.writer.js';
import { StudentIntakePrismaWriter } from './infrastructure/persistence/student-intake.prisma.writer.js';
import { AddTargetLanguageHandler } from './application/commands/add-target-language/add-target-language.handler.js';
import { CreateStudentProfileHandler } from './application/commands/create-student-profile/create-student-profile.handler.js';
import { RemoveTargetLanguageHandler } from './application/commands/remove-target-language/remove-target-language.handler.js';
import { UpdateStudentPreferencesHandler } from './application/commands/update-student-preferences/update-student-preferences.handler.js';
import { UpdateStudentProfileHandler } from './application/commands/update-student-profile/update-student-profile.handler.js';
import { GetStudentPreferencesHandler } from './application/queries/get-student-preferences/get-student-preferences.handler.js';
import { GetStudentProfileHandler } from './application/queries/get-student-profile/get-student-profile.handler.js';
import { STUDENT_PROFILE_REPOSITORY } from './domain/repositories/student-profile.repository.interface.js';
import { StudentProfilePrismaRepository } from './infrastructure/persistence/student-profile.prisma.repository.js';
import { StudentsController } from './presentation/controllers/students.controller.js';

const CommandHandlers = [
  CreateStudentProfileHandler,
  UpdateStudentProfileHandler,
  AddTargetLanguageHandler,
  RemoveTargetLanguageHandler,
  UpdateStudentPreferencesHandler,
  SubmitStudentIntakeHandler,
];

const QueryHandlers = [
  GetStudentProfileHandler,
  GetStudentPreferencesHandler,
  GetStudentIntakeHandler,
];

@Module({
  imports: [CqrsModule],
  controllers: [StudentsController],
  providers: [
    ...CommandHandlers,
    ...QueryHandlers,
    {
      provide: STUDENT_PROFILE_REPOSITORY,
      useClass: StudentProfilePrismaRepository,
    },
    { provide: STUDENT_INTAKE_WRITER, useClass: StudentIntakePrismaWriter },
    // Profile repository needed to look up the base profile by userId in handlers
    {
      provide: PROFILE_REPOSITORY,
      useClass: ProfilePrismaRepository,
    },
  ],
})
export class StudentsModule {}
