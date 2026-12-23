import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { GetGroupWeakRulesHandler } = await import(
  '../../../../src/modules/weak-rules/queries/get-weak-rules.handlers.js'
);
const { StudentAccessService } = await import(
  '../../../../src/modules/student-analytics/student-access.service.js'
);
const { GetGroupWeakRulesQuery } = await import(
  '../../../../src/modules/weak-rules/queries/weak-rules.queries.js'
);

describe('a group’s weak rules (plan 101, OQ-180)', () => {
  it('reads each learner only in the courses the group’s school teaches them', async () => {
    const asked: { learners?: unknown } = {};
    const prisma = {
      groupDirectory: {
        findUnique: async () => ({ schoolId: 's1', courseId: null }),
        findMany: async () => [{ groupId: 'g1', courseId: null }],
      },
      schoolMembership: { findUnique: async () => ({ userId: 'teacher' }) },
      groupMembership: {
        findMany: async () => [
          { userId: 'anna', groupId: 'g1' },
          { userId: 'ben', groupId: 'g1' },
        ],
      },
      enrollmentProjection: { findMany: async () => [{ userId: 'anna', containerId: 'c1' }] },
    };
    const reader = {
      read: async (input: { learners: unknown }) => {
        asked.learners = input.learners;
        return { rules: [] };
      },
    };

    await new GetGroupWeakRulesHandler(
      prisma as never,
      new StudentAccessService(prisma as never, { groupCourses: async () => null } as never),
      reader as never,
    ).execute(
      new GetGroupWeakRulesQuery('g1', 'teacher', '30'),
    );

    expect(asked.learners).toEqual([
      { userId: 'anna', courseIds: ['c1'] },
      // Nothing this school teaches them: nothing of theirs to show, not everything.
      { userId: 'ben', courseIds: [] },
    ]);
  });
});
