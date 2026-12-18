jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { PrismaCourseFreeLessonReader } from './prisma-course-free-lesson-reader.js';

function makeReader(rows: { containerVersionId: string; itemId: string }[], freeIds: string[]) {
  const prisma = {
    containerItem: { findMany: jest.fn().mockResolvedValue(rows) },
    container: { findMany: jest.fn().mockResolvedValue(freeIds.map((id) => ({ id }))) },
  };
  return { reader: new PrismaCourseFreeLessonReader(prisma as never), prisma };
}

describe('PrismaCourseFreeLessonReader (plan 91, OQ-153 (б))', () => {
  const COURSES = [
    { courseId: 'course-a', publishedVersionId: 'v-a' },
    { courseId: 'course-b', publishedVersionId: 'v-b' },
  ];

  it('counts the free modules of each course’s published version', async () => {
    const { reader } = makeReader(
      [
        { containerVersionId: 'v-a', itemId: 'm1' },
        { containerVersionId: 'v-a', itemId: 'm2' },
        { containerVersionId: 'v-a', itemId: 'm3' },
        { containerVersionId: 'v-b', itemId: 'm4' },
      ],
      ['m1', 'm2'],
    );

    const counts = await reader.forCourses(COURSES);

    expect(counts).toEqual(
      new Map([
        ['course-a', 2],
        ['course-b', 0],
      ]),
    );
  });

  it('reads container rows of the published versions only, and asks for free published modules', async () => {
    const { reader, prisma } = makeReader([{ containerVersionId: 'v-a', itemId: 'm1' }], ['m1']);

    await reader.forCourses(COURSES);

    expect(prisma.containerItem.findMany).toHaveBeenCalledWith({
      where: { containerVersionId: { in: ['v-a', 'v-b'] }, itemType: 'CONTAINER' },
      select: { containerVersionId: true, itemId: true },
    });
    expect(prisma.container.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['m1'] },
        containerType: 'MODULE',
        accessTier: 'PUBLIC_FREE',
        deletedAt: null,
        archivedAt: null,
        currentPublishedVersionId: { not: null },
      },
      select: { id: true },
    });
  });

  it('skips the second query when no course holds a module', async () => {
    const { reader, prisma } = makeReader([], []);

    const counts = await reader.forCourses(COURSES);

    expect(prisma.container.findMany).not.toHaveBeenCalled();
    expect([...counts.values()]).toEqual([0, 0]);
  });

  it('asks nothing for an empty page', async () => {
    const { reader, prisma } = makeReader([], []);

    expect((await reader.forCourses([])).size).toBe(0);
    expect(prisma.containerItem.findMany).not.toHaveBeenCalled();
  });
});
