import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { GetGroupWeakRulesHandler } = await import(
  '../../../../src/modules/weak-rules/queries/get-weak-rules.handlers.js'
);
const { GetGroupWeakRulesQuery } = await import(
  '../../../../src/modules/weak-rules/queries/weak-rules.queries.js'
);

describe('a group’s weak rules (plan 101, OQ-180)', () => {
  it('reads each learner only in the courses they take through the group’s school', async () => {
    const asked: { where?: unknown; learners?: unknown } = {};
    const prisma = {
      groupDirectory: { findUnique: async () => ({ schoolId: 's1', courseId: null }) },
      schoolMembership: { findUnique: async () => ({ userId: 'teacher' }) },
      groupMembership: { findMany: async () => [{ userId: 'anna' }, { userId: 'ben' }] },
      enrollmentProjection: {
        findMany: async ({ where }: { where: unknown }) => {
          asked.where = where;
          return [{ userId: 'anna', containerId: 'c1' }];
        },
      },
    };
    const reader = {
      read: async (input: { learners: unknown }) => {
        asked.learners = input.learners;
        return { rules: [] };
      },
    };

    await new GetGroupWeakRulesHandler(prisma as never, reader as never).execute(
      new GetGroupWeakRulesQuery('g1', 'teacher', '30'),
    );

    expect(asked.where).toEqual({ schoolId: 's1', userId: { in: ['anna', 'ben'] } });
    expect(asked.learners).toEqual([
      { userId: 'anna', courseIds: ['c1'] },
      // Nothing through this school: nothing of theirs to show, not everything.
      { userId: 'ben', courseIds: [] },
    ]);
  });
});
