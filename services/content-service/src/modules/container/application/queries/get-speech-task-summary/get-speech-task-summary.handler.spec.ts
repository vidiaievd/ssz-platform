import type { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { GetSpeechTaskSummaryHandler } from './get-speech-task-summary.handler.js';
import { GetSpeechTaskSummaryQuery } from './get-speech-task-summary.query.js';

jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

describe('GetSpeechTaskSummaryHandler', () => {
  it('counts exercises, places and places without criteria, modules included', async () => {
    const items: Record<string, Array<{ itemType: string; itemId: string }>> = {
      v_course: [{ itemType: 'CONTAINER', itemId: 'module' }],
      v_module: [
        { itemType: 'EXERCISE', itemId: 'e1' },
        { itemType: 'EXERCISE', itemId: 'e2' },
      ],
    };
    const prisma = {
      container: {
        findFirst: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve({
            id: where.id,
            ownerSchoolId: null,
            currentPublishedVersionId: `v_${where.id}`,
          }),
        ),
      },
      containerItem: {
        findMany: jest.fn(({ where }: { where: { containerVersionId: string } }) =>
          Promise.resolve(items[where.containerVersionId]),
        ),
      },
      exerciseItemTarget: {
        findMany: jest.fn().mockResolvedValue([
          { exerciseId: 'e1', atomId: 'be.raad', criteria: null },
          { exerciseId: 'e1', atomId: 'be.raad', criteria: { yes: 'a', partly: 'b' } },
          { exerciseId: 'e2', atomId: 'be.raad', criteria: null },
        ]),
      },
      canDoDescriptor: {
        findMany: jest.fn().mockResolvedValue([
          {
            key: 'be.raad',
            cefrLevel: 'B1',
            position: 1,
            localizations: [{ language: 'en', text: 'ask for advice' }],
          },
        ]),
      },
    } as unknown as PrismaService;

    const result = await new GetSpeechTaskSummaryHandler(prisma).execute(
      new GetSpeechTaskSummaryQuery('course', 'published', 'uk'),
    );

    expect(result.value.tasks).toEqual([
      {
        taskKey: 'be.raad',
        title: 'ask for advice',
        level: 'B1',
        exercises: 2,
        places: 3,
        withoutCriteria: 2,
      },
    ]);
  });
});
