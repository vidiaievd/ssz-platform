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
  return new StudentAccessService(prisma as never, {} as never);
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

describe('which courses’ facts a viewer sees (plan 101, OQ-180 / OQ-188)', () => {
  /** What organization answers about the groups' courses; null — it could not be asked. */
  let fromOrganization: Array<{ userId: string; courseIds: string[] }> | null = [];
  const enrollments = [
    { userId: 'anna', schoolId: 's1', containerId: 'course-school' },
    { userId: 'anna', schoolId: 's2', containerId: 'course-elsewhere' },
    { userId: 'anna', schoolId: null, containerId: 'course-own' },
    { userId: 'anna', schoolId: null, containerId: 'course-group' },
  ];
  const members = [
    { userId: 'teacher', schoolId: 's1' },
    { userId: 'anna', schoolId: 's1' },
    { userId: 'anna', schoolId: 's2' },
  ];
  const groups = [
    { groupId: 'g-run', schoolId: 's1', status: 'active', courseId: 'course-group' },
    { groupId: 'g-past', schoolId: 's1', status: 'archived', courseId: 'course-past' },
    { groupId: 'g-draft', schoolId: 's1', status: 'draft', courseId: 'course-draft' },
    { groupId: 'g-bare', schoolId: 's1', status: 'active', courseId: null },
    { groupId: 'g-other', schoolId: 's2', status: 'active', courseId: 'course-other-group' },
  ];
  type In = { in: string[] };
  type Where = { userId: string | In; schoolId?: In };
  const matching = <T extends { userId: string; schoolId: string | null }>(all: T[], where: Where) =>
    all.filter(
      (row) =>
        (typeof where.userId === 'string'
          ? row.userId === where.userId
          : where.userId.in.includes(row.userId)) &&
        (where.schoolId === undefined || where.schoolId.in.includes(row.schoolId ?? '')),
    );
  const service = new StudentAccessService({
    schoolMembership: {
      findMany: async ({ where }: { where: Where }) => matching(members, where),
      findFirst: async ({ where }: { where: Where }) => matching(members, where)[0] ?? null,
    },
    enrollmentProjection: {
      findMany: async ({ where }: { where: Where }) => matching(enrollments, where),
    },
    groupMembership: {
      findMany: async ({ where }: { where: Where }) =>
        matching(
          groups.map(({ groupId, schoolId }) => ({ userId: 'anna', groupId, schoolId })),
          where,
        ),
    },
    groupDirectory: {
      findMany: async ({ where }: { where: { groupId: In; status: { not: string } } }) =>
        groups.filter(
          (group) => where.groupId.in.includes(group.groupId) && group.status !== where.status.not,
        ),
    },
  } as never, { groupCourses: async () => fromOrganization } as never);

  it('shows the learner everything of their own', async () => {
    await expect(service.visibleCourses('anna', 'anna')).resolves.toBeNull();
  });

  it('shows a teacher what the shared school teaches: its enrolments and its groups’ courses', async () => {
    // `course-group` was taken on the learner's own before the school's group for it.
    await expect(service.visibleCourses('anna', 'teacher')).resolves.toEqual([
      'course-school',
      'course-group',
      'course-past',
    ]);
  });

  it('adds the additional materials organization knows of', async () => {
    fromOrganization = [{ userId: 'anna', courseIds: ['course-material', 'course-school'] }];
    await expect(service.visibleCourses('anna', 'teacher')).resolves.toEqual([
      'course-school',
      'course-group',
      'course-past',
      'course-material',
    ]);
  });

  it('answers the narrower list when organization cannot be asked', async () => {
    fromOrganization = null;
    await expect(service.visibleCourses('anna', 'teacher')).resolves.toHaveLength(3);
  });

  it('still answers "not found" to a stranger', async () => {
    await expect(service.visibleCourses('anna', 'stranger')).rejects.toThrow('Student not found');
  });
});
