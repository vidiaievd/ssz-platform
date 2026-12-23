import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { StudentAccessService } = await import(
  '../../../../src/modules/student-analytics/student-access.service.js'
);

function serviceFor(viewerSchools: string[], studentShares: boolean) {
  const prisma = {
    schoolMembership: {
      findMany: async () => viewerSchools.map((schoolId) => ({ schoolId })),
      findFirst: async () => (studentShares ? { userId: 'anna' } : null),
    },
  };
  return new StudentAccessService(prisma as never);
}

describe('who may read a learner’s numbers', () => {
  it('lets a learner read their own without asking about schools', async () => {
    // No memberships at all: a learner enrolled on their own still has a profile.
    await expect(serviceFor([], false).assertMayRead('anna', 'anna')).resolves.toBeUndefined();
  });

  it('lets a colleague of the learner’s school read them', async () => {
    await expect(serviceFor(['s1'], true).assertMayRead('anna', 'teacher')).resolves.toBeUndefined();
  });

  it('answers "not found" to a stranger, not "forbidden"', async () => {
    // Whether this person is a student of that school is itself not ours to confirm.
    await expect(serviceFor(['s2'], false).assertMayRead('anna', 'teacher')).rejects.toThrow(
      'Student not found',
    );
  });

  it('answers "not found" to somebody in no school at all', async () => {
    await expect(serviceFor([], false).assertMayRead('anna', 'stranger')).rejects.toThrow(
      'Student not found',
    );
  });
});

describe('which courses’ facts a viewer sees (plan 101, OQ-180)', () => {
  const rows = [
    { userId: 'anna', schoolId: 's1', containerId: 'course-school' },
    { userId: 'anna', schoolId: 's1', containerId: 'course-school' },
    { userId: 'anna', schoolId: 's2', containerId: 'course-elsewhere' },
    { userId: 'anna', schoolId: null, containerId: 'course-own' },
  ];
  const members = [
    { userId: 'teacher', schoolId: 's1' },
    { userId: 'anna', schoolId: 's1' },
    { userId: 'anna', schoolId: 's2' },
  ];
  type Where = { userId: string; schoolId?: { in: string[] } };
  const matching = <T extends { userId: string; schoolId: string | null }>(all: T[], where: Where) =>
    all.filter(
      (row) =>
        row.userId === where.userId &&
        (where.schoolId === undefined || where.schoolId.in.includes(row.schoolId ?? '')),
    );
  const service = new StudentAccessService({
    schoolMembership: {
      findMany: async ({ where }: { where: Where }) => matching(members, where),
      findFirst: async ({ where }: { where: Where }) => matching(members, where)[0] ?? null,
    },
    enrollmentProjection: {
      findMany: async ({ where }: { where: Where }) => matching(rows, where),
    },
  } as never);

  it('shows the learner everything of their own', async () => {
    await expect(service.visibleCourses('anna', 'anna')).resolves.toBeNull();
  });

  it('shows a teacher only the courses taken through a school they share', async () => {
    await expect(service.visibleCourses('anna', 'teacher')).resolves.toEqual(['course-school']);
  });

  it('still answers "not found" to a stranger', async () => {
    await expect(service.visibleCourses('anna', 'stranger')).rejects.toThrow('Student not found');
  });
});
