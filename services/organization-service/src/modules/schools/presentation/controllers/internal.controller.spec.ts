import { jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { InternalController } from './internal.controller.js';

const SCHOOL_ID = '11111111-0000-4000-8000-000000000001';
const OWNER_ID = '22222222-0000-4000-8000-000000000002';
const TEACHER_ID = '33333333-0000-4000-8000-000000000003';
const STRANGER_ID = '44444444-0000-4000-8000-000000000004';

type FakeSchool = { ownerId: string; status?: string; members: Array<{ userId: string; role: string }> };

function makeController(fake: FakeSchool) {
  const school = { status: 'active', ...fake };
  const queryBus = { execute: jest.fn<() => Promise<unknown>>().mockResolvedValue(school) };
  return new InternalController(queryBus as never, {} as never, {} as never);
}

const SCHOOL = {
  ownerId: OWNER_ID,
  members: [{ userId: TEACHER_ID, role: 'TEACHER' }],
};

describe('InternalController.getMemberRole', () => {
  it('answers with the role written on the roster', async () => {
    const controller = makeController(SCHOOL);

    await expect(controller.getMemberRole(SCHOOL_ID, TEACHER_ID)).resolves.toEqual({
      schoolId: SCHOOL_ID,
      userId: TEACHER_ID,
      role: 'TEACHER',
      schoolStatus: 'active',
    });
  });

  // Plan 90, phase 5: a suspended school keeps its people; the caller refuses changes by the status.
  it('keeps the role in a suspended school and says it is suspended', async () => {
    const controller = makeController({ ...SCHOOL, status: 'suspended' });

    await expect(controller.getMemberRole(SCHOOL_ID, TEACHER_ID)).resolves.toMatchObject({
      role: 'TEACHER',
      schoolStatus: 'suspended',
    });
  });

  it.each(['closed', 'purged'])('answers nobody, the owner included, once the school is %s', async (status) => {
    const controller = makeController({ ...SCHOOL, status });

    await expect(controller.getMemberRole(SCHOOL_ID, TEACHER_ID)).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.getMemberRole(SCHOOL_ID, OWNER_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  // Creating a school writes no roster row for its owner: ownership lives in
  // `schools.ownerId`. Reading only the roster answered "not a member" about the one
  // person who answers for the school — live, an owner was refused permission to assign
  // homework to their own group.
  it('answers OWNER for the owner, who is not on the roster', async () => {
    const controller = makeController(SCHOOL);

    await expect(controller.getMemberRole(SCHOOL_ID, OWNER_ID)).resolves.toMatchObject({
      role: 'OWNER',
    });
  });

  // An owner who also sits on the roster keeps whatever was written there; nothing here
  // silently promotes them.
  it('lets a roster row win over ownership', async () => {
    const controller = makeController({
      ownerId: OWNER_ID,
      members: [{ userId: OWNER_ID, role: 'CONTENT_ADMIN' }],
    });

    await expect(controller.getMemberRole(SCHOOL_ID, OWNER_ID)).resolves.toMatchObject({
      role: 'CONTENT_ADMIN',
    });
  });

  it('still refuses somebody who is neither', async () => {
    const controller = makeController(SCHOOL);

    await expect(controller.getMemberRole(SCHOOL_ID, STRANGER_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

// Plan 90, phase 5, step 7: exercise-engine and content read a school's status to refuse work in it.
describe('InternalController.getSchoolStatus', () => {
  const withStatus = (status: string | null) =>
    new InternalController({} as never, {} as never, {
      findStatus: jest.fn<() => Promise<string | null>>().mockResolvedValue(status),
    } as never);

  it.each(['active', 'suspended', 'closed', 'purged'])('answers %s as it is', async (status) => {
    await expect(withStatus(status).getSchoolStatus(SCHOOL_ID)).resolves.toEqual({ schoolId: SCHOOL_ID, status });
  });

  it('answers 404 for a school nobody knows', async () => {
    await expect(withStatus(null).getSchoolStatus(SCHOOL_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('InternalController.getGroupCourses (plan 101, OQ-188)', () => {
  const withTaught = (taught: Map<string, string[]>) => {
    const findTaughtCourses = jest.fn<() => Promise<Map<string, string[]>>>().mockResolvedValue(taught);
    const controller = new InternalController({} as never, { findTaughtCourses } as never, {} as never);
    return { controller, findTaughtCourses };
  };

  it('lists the courses of each learner who sits in a group', async () => {
    const { controller } = withTaught(new Map([[TEACHER_ID, ['c1', 'c2']]]));

    await expect(
      controller.getGroupCourses(SCHOOL_ID, { userIds: [TEACHER_ID, STRANGER_ID] }),
    ).resolves.toEqual({ learners: [{ userId: TEACHER_ID, courseIds: ['c1', 'c2'] }] });
  });

  it('asks nothing for nobody and refuses an id that is not one', async () => {
    const { controller, findTaughtCourses } = withTaught(new Map());

    await expect(controller.getGroupCourses(SCHOOL_ID, {})).resolves.toEqual({ learners: [] });
    await expect(controller.getGroupCourses(SCHOOL_ID, { userIds: ['x'] })).rejects.toThrow(
      'At most 500',
    );
    expect(findTaughtCourses).not.toHaveBeenCalled();
  });
});
