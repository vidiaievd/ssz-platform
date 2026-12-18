import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type {
  ICourseFreeLessonReader,
  PublishedCourseRef,
} from '../../application/ports/course-free-lesson-reader.port.js';

/**
 * Two queries for a whole catalogue page: the container rows of the published versions, then
 * which of those containers are free modules. Prisma takes enum member names (`PUBLIC_FREE`),
 * not their `@map` values.
 */
@Injectable()
export class PrismaCourseFreeLessonReader implements ICourseFreeLessonReader {
  constructor(private readonly prisma: PrismaService) {}

  async forCourses(courses: readonly PublishedCourseRef[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>(courses.map((c) => [c.courseId, 0]));
    if (courses.length === 0) return counts;

    const courseOfVersion = new Map(courses.map((c) => [c.publishedVersionId, c.courseId]));
    const rows = await this.prisma.containerItem.findMany({
      where: { containerVersionId: { in: [...courseOfVersion.keys()] }, itemType: 'CONTAINER' },
      select: { containerVersionId: true, itemId: true },
    });
    if (rows.length === 0) return counts;

    const free = await this.prisma.container.findMany({
      where: {
        id: { in: [...new Set(rows.map((r) => r.itemId))] },
        containerType: 'MODULE',
        accessTier: 'PUBLIC_FREE',
        deletedAt: null,
        archivedAt: null,
        currentPublishedVersionId: { not: null },
      },
      select: { id: true },
    });
    const freeIds = new Set(free.map((m) => m.id));

    for (const row of rows) {
      if (!freeIds.has(row.itemId)) continue;
      const courseId = courseOfVersion.get(row.containerVersionId);
      if (courseId !== undefined) counts.set(courseId, (counts.get(courseId) ?? 0) + 1);
    }
    return counts;
  }
}
