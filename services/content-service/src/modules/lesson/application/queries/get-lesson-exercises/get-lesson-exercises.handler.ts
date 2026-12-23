import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { GetLessonExercisesQuery } from './get-lesson-exercises.query.js';

export interface LessonExerciseLink {
  exerciseId: string;
  title: string | null;
  templateCode: string;
  difficultyLevel: string;
}

@QueryHandler(GetLessonExercisesQuery)
export class GetLessonExercisesHandler implements IQueryHandler<
  GetLessonExercisesQuery,
  LessonExerciseLink[]
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetLessonExercisesQuery): Promise<LessonExerciseLink[]> {
    const links = await this.prisma.contentRelation.findMany({
      where: {
        sourceType: 'LESSON',
        sourceId: query.lessonId,
        relationKind: 'PRACTICED_BY',
        targetType: 'EXERCISE',
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { targetId: true },
    });
    if (links.length === 0) return [];

    const exercises = await this.prisma.exercise.findMany({
      where: { id: { in: links.map((link) => link.targetId) }, deletedAt: null },
      select: {
        id: true,
        title: true,
        difficultyLevel: true,
        template: { select: { code: true } },
      },
    });
    const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));

    return links.flatMap(({ targetId }) => {
      const exercise = byId.get(targetId);
      if (!exercise) return [];
      return [
        {
          exerciseId: exercise.id,
          title: exercise.title,
          templateCode: exercise.template.code,
          difficultyLevel: exercise.difficultyLevel,
        },
      ];
    });
  }
}
