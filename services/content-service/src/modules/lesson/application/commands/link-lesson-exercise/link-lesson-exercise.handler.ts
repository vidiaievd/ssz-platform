import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { LinkLessonExerciseCommand } from './link-lesson-exercise.command.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { LessonDomainError } from '../../../domain/exceptions/lesson-domain.exceptions.js';
import { LESSON_REPOSITORY } from '../../../domain/repositories/lesson.repository.interface.js';
import type { ILessonRepository } from '../../../domain/repositories/lesson.repository.interface.js';
import { EXERCISE_REPOSITORY } from '../../../../exercise/domain/repositories/exercise.repository.interface.js';
import type { IExerciseRepository } from '../../../../exercise/domain/repositories/exercise.repository.interface.js';
import { CONTENT_RELATION_REPOSITORY } from '../../../../content-relation/domain/repositories/content-relation.repository.interface.js';
import type { IContentRelationRepository } from '../../../../content-relation/domain/repositories/content-relation.repository.interface.js';
import { ContentRelationEntity } from '../../../../content-relation/domain/entities/content-relation.entity.js';
import { RelatableEntityType } from '../../../../content-relation/domain/types/relatable-entity-type.js';
import { RelationKind } from '../../../../content-relation/domain/types/relation-kind.js';

/**
 * "This exercise is about this text" (plan 101, step 36): `lesson PRACTICED_BY exercise`. It says
 * where the exercise belongs, not what it practises, so no reader of atoms may count it. An
 * exercise may be about a rule and about a text at once. Linking twice is one link.
 */
@CommandHandler(LinkLessonExerciseCommand)
export class LinkLessonExerciseHandler implements ICommandHandler<
  LinkLessonExerciseCommand,
  Result<void, LessonDomainError>
> {
  constructor(
    @Inject(LESSON_REPOSITORY)
    private readonly lessonRepo: ILessonRepository,
    @Inject(EXERCISE_REPOSITORY)
    private readonly exerciseRepo: IExerciseRepository,
    @Inject(CONTENT_RELATION_REPOSITORY)
    private readonly relationRepo: IContentRelationRepository,
  ) {}

  async execute(command: LinkLessonExerciseCommand): Promise<Result<void, LessonDomainError>> {
    const lesson = await this.lessonRepo.findById(command.lessonId);
    if (!lesson || lesson.deletedAt !== null) {
      return Result.fail(LessonDomainError.LESSON_NOT_FOUND);
    }
    const exercise = await this.exerciseRepo.findById(command.exerciseId);
    if (!exercise || exercise.deletedAt !== null) {
      return Result.fail(LessonDomainError.EXERCISE_NOT_FOUND);
    }

    await this.relationRepo.save(
      ContentRelationEntity.create({
        sourceType: RelatableEntityType.LESSON,
        sourceId: command.lessonId,
        targetType: RelatableEntityType.EXERCISE,
        targetId: command.exerciseId,
        relationKind: RelationKind.PRACTICED_BY,
        ownerSchoolId: lesson.ownerSchoolId,
        createdByUserId: command.userId,
      }),
    );
    return Result.ok();
  }
}
