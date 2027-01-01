import { jest } from '@jest/globals';
import { LessonGeneratorService, type GenerateLessonsInput } from './lesson-generator.service.js';
import type { Lesson } from '../../domain/entities/lesson.entity.js';

const input = (groupId: string) =>
  ({ groupId, schoolId: 's', teacherId: null, slots: [], courseId: null, startDate: new Date() }) as GenerateLessonsInput;

/** A store whose delete refuses a row already gone, as Prisma does. */
function setup() {
  const rows = new Map<string, Lesson>();
  rows.set('old', {
    id: 'old', extra: false, status: 'scheduled', scores: [], planIndex: 0,
    date: new Date('2999-01-01'), startTime: '18:00',
  } as unknown as Lesson);
  const lessons = {
    findAllByGroup: jest.fn(async () => [...rows.values()]),
    delete: jest.fn(async (id: string) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (!rows.delete(id)) throw new Error('No record was found for a delete');
    }),
    createMany: jest.fn(async () => []),
  };
  const service = new LessonGeneratorService(lessons as never, {} as never, {} as never, {} as never);
  return { service, lessons };
}

describe('LessonGeneratorService.regenerateTail', () => {
  it('runs one at a time for a group, so a row is deleted once', async () => {
    const { service, lessons } = setup();
    await expect(
      Promise.all([service.regenerateTail(input('g')), service.regenerateTail(input('g'))]),
    ).resolves.toEqual([[], []]);
    expect(lessons.delete).toHaveBeenCalledTimes(1);
  });

  it('lets the next run through after one that failed', async () => {
    const { service, lessons } = setup();
    lessons.findAllByGroup.mockRejectedValueOnce(new Error('database down'));
    const first = service.regenerateTail(input('g'));
    const second = service.regenerateTail(input('g'));
    await expect(first).rejects.toThrow('database down');
    await expect(second).resolves.toEqual([]);
  });
});
