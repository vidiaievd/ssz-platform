import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { UnlinkLessonExerciseCommand } from './unlink-lesson-exercise.command.js';
import { CONTENT_RELATION_REPOSITORY } from '../../../../content-relation/domain/repositories/content-relation.repository.interface.js';
import type { IContentRelationRepository } from '../../../../content-relation/domain/repositories/content-relation.repository.interface.js';
import { RelatableEntityType } from '../../../../content-relation/domain/types/relatable-entity-type.js';
import { RelationKind } from '../../../../content-relation/domain/types/relation-kind.js';

/** Takes the exercise off the text; the exercise stays where it is. Idempotent. */
@CommandHandler(UnlinkLessonExerciseCommand)
export class UnlinkLessonExerciseHandler implements ICommandHandler<
  UnlinkLessonExerciseCommand,
  void
> {
  constructor(
    @Inject(CONTENT_RELATION_REPOSITORY)
    private readonly relationRepo: IContentRelationRepository,
  ) {}

  async execute(command: UnlinkLessonExerciseCommand): Promise<void> {
    const link = await this.relationRepo.findExact(
      RelatableEntityType.LESSON,
      command.lessonId,
      RelationKind.PRACTICED_BY,
      RelatableEntityType.EXERCISE,
      command.exerciseId,
    );
    if (link) await this.relationRepo.delete(link.id);
  }
}
