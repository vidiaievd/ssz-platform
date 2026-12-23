import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { GetExerciseTextsQuery } from './get-exercise-texts.query.js';

export interface ExerciseTextLink {
  lessonId: string;
  title: string;
  kind: string;
}

@QueryHandler(GetExerciseTextsQuery)
export class GetExerciseTextsHandler implements IQueryHandler<
  GetExerciseTextsQuery,
  ExerciseTextLink[]
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetExerciseTextsQuery): Promise<ExerciseTextLink[]> {
    const links = await this.prisma.contentRelation.findMany({
      where: {
        targetType: 'EXERCISE',
        targetId: query.exerciseId,
        relationKind: 'PRACTICED_BY',
        sourceType: 'LESSON',
      },
      select: { sourceId: true },
    });
    if (links.length === 0) return [];

    const lessons = await this.prisma.lesson.findMany({
      where: { id: { in: links.map((link) => link.sourceId) }, deletedAt: null },
      orderBy: { title: 'asc' },
      select: { id: true, title: true, kind: true },
    });
    // Prisma answers with the member name; the API speaks the mapped value.
    return lessons.map((lesson) => ({
      lessonId: lesson.id,
      title: lesson.title,
      kind: lesson.kind.toLowerCase(),
    }));
  }
}
