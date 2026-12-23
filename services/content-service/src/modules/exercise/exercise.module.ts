import { Module, OnModuleInit, Inject } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { EntityResolverRegistry } from '../../shared/access-control/infrastructure/registry/entity-resolver-registry.js';
import { TaggableEntityType } from '../../shared/access-control/domain/types/taggable-entity-type.js';
import type { IExerciseRepository } from './domain/repositories/exercise.repository.interface.js';

// Infrastructure — Prisma repositories
import { PrismaExerciseRepository } from './infrastructure/persistence/prisma-exercise.repository.js';
import { PrismaExerciseItemTargetRepository } from './infrastructure/persistence/prisma-exercise-item-target.repository.js';
import { PrismaExerciseInstructionRepository } from './infrastructure/persistence/prisma-exercise-instruction.repository.js';
import { PrismaCourseDictionaryReader } from './infrastructure/persistence/prisma-course-dictionary.reader.js';

// DI tokens
import { EXERCISE_REPOSITORY } from './domain/repositories/exercise.repository.interface.js';
import { EXERCISE_ITEM_TARGET_REPOSITORY } from './domain/repositories/exercise-item-target.repository.interface.js';
import { EXERCISE_INSTRUCTION_REPOSITORY } from './domain/repositories/exercise-instruction.repository.interface.js';
import { COURSE_DICTIONARY_READER } from './domain/repositories/course-dictionary.reader.interface.js';
import { EXERCISE_TEMPLATE_REPOSITORY } from '../exercise-template/domain/repositories/exercise-template.repository.interface.js';
import { PrismaExerciseTemplateRepository } from '../exercise-template/infrastructure/persistence/prisma-exercise-template.repository.js';

// Command handlers
import { CreateExerciseHandler } from './application/commands/create-exercise/create-exercise.handler.js';
import { UpdateExerciseHandler } from './application/commands/update-exercise/update-exercise.handler.js';
import { DeleteExerciseHandler } from './application/commands/delete-exercise/delete-exercise.handler.js';
import { UpsertExerciseInstructionHandler } from './application/commands/upsert-instruction/upsert-instruction.handler.js';
import { DeleteExerciseInstructionHandler } from './application/commands/delete-instruction/delete-instruction.handler.js';
import { SetExerciseSkillsHandler } from './application/commands/set-exercise-skills/set-exercise-skills.handler.js';

// Query handlers
import { GetExercisesHandler } from './application/queries/get-exercises/get-exercises.handler.js';
import { GetExerciseHandler } from './application/queries/get-exercise/get-exercise.handler.js';
import { GetExerciseForDisplayHandler } from './application/queries/get-exercise-for-display/get-exercise-for-display.handler.js';
import { GetExerciseWithAnswersHandler } from './application/queries/get-exercise-with-answers/get-exercise-with-answers.handler.js';
import { GetExerciseInstructionsHandler } from './application/queries/get-exercise-instructions/get-exercise-instructions.handler.js';
import { GetExerciseEnvelopeHandler } from './application/queries/get-exercise-envelope/get-exercise-envelope.handler.js';
import { GetExerciseAxesHandler } from './application/queries/get-exercise-axes/get-exercise-axes.handler.js';

// Controller
import { ExerciseController } from './presentation/controllers/exercise.controller.js';

import { SetItemTargetsHandler } from './application/commands/set-item-targets/set-item-targets.handler.js';
import { GetItemTargetsHandler } from './application/queries/get-item-targets/get-item-targets.handler.js';
import { DescribeAtomsHandler } from './application/queries/describe-atoms/describe-atoms.handler.js';
import { GetTargetSuggestionsHandler } from './application/queries/get-target-suggestions/get-target-suggestions.handler.js';
import { GetCourseDictionaryHandler } from './application/queries/get-course-dictionary/get-course-dictionary.handler.js';
import { GetExerciseTextsHandler } from './application/queries/get-exercise-texts/get-exercise-texts.handler.js';

const CommandHandlers = [
  CreateExerciseHandler,
  UpdateExerciseHandler,
  DeleteExerciseHandler,
  UpsertExerciseInstructionHandler,
  DeleteExerciseInstructionHandler,
  SetExerciseSkillsHandler,
  SetItemTargetsHandler,
];

const QueryHandlers = [
  GetExerciseTextsHandler,
  GetExercisesHandler,
  GetExerciseHandler,
  GetExerciseForDisplayHandler,
  GetExerciseWithAnswersHandler,
  GetExerciseInstructionsHandler,
  GetExerciseEnvelopeHandler,
  GetExerciseAxesHandler,
  GetItemTargetsHandler,
  DescribeAtomsHandler,
  GetTargetSuggestionsHandler,
  GetCourseDictionaryHandler,
];

@Module({
  imports: [CqrsModule],
  controllers: [ExerciseController],
  providers: [
    // Repository bindings
    { provide: EXERCISE_REPOSITORY, useClass: PrismaExerciseRepository },
    {
      provide: EXERCISE_ITEM_TARGET_REPOSITORY,
      useClass: PrismaExerciseItemTargetRepository,
    },
    { provide: EXERCISE_INSTRUCTION_REPOSITORY, useClass: PrismaExerciseInstructionRepository },
    { provide: COURSE_DICTIONARY_READER, useClass: PrismaCourseDictionaryReader },
    { provide: EXERCISE_TEMPLATE_REPOSITORY, useClass: PrismaExerciseTemplateRepository },

    // CQRS handlers
    ...CommandHandlers,
    ...QueryHandlers,
  ],
  exports: [EXERCISE_REPOSITORY],
})
export class ExerciseModule implements OnModuleInit {
  constructor(
    private readonly registry: EntityResolverRegistry,
    @Inject(EXERCISE_REPOSITORY) private readonly exerciseRepo: IExerciseRepository,
  ) {}

  onModuleInit(): void {
    this.registry.register(TaggableEntityType.EXERCISE, async (id) => {
      const exercise = await this.exerciseRepo.findById(id);
      if (!exercise) return null;
      return {
        id: exercise.id,
        entityType: TaggableEntityType.EXERCISE,
        ownerUserId: exercise.ownerUserId,
        ownerSchoolId: exercise.ownerSchoolId,
        visibility: exercise.visibility,
        deletedAt: exercise.deletedAt,
        title: exercise.title,
      };
    });
  }
}
