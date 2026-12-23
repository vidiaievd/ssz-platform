import { jest } from '@jest/globals';
import { AddGroupMemberHandler } from './add-group-member.handler.js';
import { AddGroupMemberCommand } from './add-group-member.command.js';
import { School } from '../../../domain/entities/school.entity.js';
import { SchoolMember } from '../../../domain/entities/school-member.entity.js';
import type { SchoolGroup } from '../../../domain/entities/school-group.entity.js';
import { MemberRole } from '../../../domain/value-objects/member-role.vo.js';
import { SchoolKind } from '../../../domain/value-objects/school-kind.vo.js';

function makeWorkspace(kind: SchoolKind, role: MemberRole = MemberRole.STUDENT): School {
  const school = School.create(
    { id: 's-1', name: kind === SchoolKind.SOLO ? 'My students' : 'Test School', slug: 's', ownerId: 'owner-1', kind },
    'evt-1',
  );
  school.addMember(
    SchoolMember.create({ id: 'm-row', schoolId: 's-1', userId: 'student-1', role, joinedAt: new Date(), name: null, avatarUrl: null }),
    'owner-1',
    'evt-2',
  );
  return school;
}

function makeGroup(
  overrides: { isDefault?: boolean; materials?: Array<{ courseId: string }> } = {},
): SchoolGroup {
  return {
    id: 'g-1',
    name: 'Probe 91',
    schoolId: 's-1',
    isDeleted: false,
    isDefault: overrides.isDefault ?? false,
    courseId: 'c-1',
    materials: overrides.materials ?? [],
    status: 'active',
  } as unknown as SchoolGroup;
}

/** Plan 91, 1.8-49: a tutor putting a learner into a group is the learner's news. */
describe('AddGroupMemberHandler — the learner hears about the group', () => {
  let schoolRepo: { findById: jest.Mock<(id: string) => Promise<School | null>> };
  let groupRepo: { findById: jest.Mock<(id: string) => Promise<SchoolGroup | null>>; saveWithMember: jest.Mock<() => Promise<void>> };
  let membershipRepo: { findBySchoolAndStudent: jest.Mock<() => Promise<unknown>> };
  let profileService: { getProfileSummary: jest.Mock<() => Promise<unknown>> };
  let eventPublisher: { publish: jest.Mock<(e: unknown) => Promise<void>> };
  let handler: AddGroupMemberHandler;

  const assigned = () =>
    eventPublisher.publish.mock.calls
      .map(([e]) => e as Record<string, unknown>)
      .filter((e) => e.eventType === 'school.enrollment.group_assigned');

  beforeEach(() => {
    schoolRepo = { findById: jest.fn() };
    groupRepo = { findById: jest.fn(), saveWithMember: jest.fn() };
    membershipRepo = { findBySchoolAndStudent: jest.fn() };
    profileService = { getProfileSummary: jest.fn() };
    eventPublisher = { publish: jest.fn() };

    schoolRepo.findById.mockResolvedValue(makeWorkspace(SchoolKind.SOLO));
    groupRepo.findById.mockResolvedValue(makeGroup());
    membershipRepo.findBySchoolAndStudent.mockResolvedValue({ id: 'ms-1', status: 'active' });
    profileService.getProfileSummary.mockResolvedValue({ userId: 'owner-1', name: 'Kari Nordmann', email: null, avatarUrl: null });

    handler = new AddGroupMemberHandler(
      schoolRepo as never,
      groupRepo as never,
      eventPublisher as never,
      membershipRepo as never,
      profileService as never,
    );
  });

  const add = () => handler.execute(new AddGroupMemberCommand('owner-1', 's-1', 'g-1', 'student-1'));

  it('a SOLO learner put into a real group gets one notice naming the group and the tutor', async () => {
    await add();

    expect(eventPublisher.publish).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'school.group.member.added' }));
    expect(assigned()).toEqual([
      expect.objectContaining({
        membershipId: 'ms-1',
        studentId: 'student-1',
        groupId: 'g-1',
        groupName: 'Probe 91',
        schoolKind: 'SOLO',
        tutorName: 'Kari Nordmann',
      }),
    ]);
  });

  it('the hidden default group is never announced', async () => {
    groupRepo.findById.mockResolvedValue(makeGroup({ isDefault: true }));

    await add();

    expect(assigned()).toEqual([]);
  });

  it('a learner still being placed hears from placement, not twice', async () => {
    membershipRepo.findBySchoolAndStudent.mockResolvedValue({ id: 'ms-1', status: 'placement-review' });

    await add();

    expect(assigned()).toEqual([]);
  });

  it('a profile-service failure costs only the tutor\'s name', async () => {
    profileService.getProfileSummary.mockRejectedValue(new Error('down'));

    await add();

    expect(assigned()).toEqual([expect.objectContaining({ schoolKind: 'SOLO', tutorName: null })]);
  });

  it('a school announces nothing here — its placement does', async () => {
    schoolRepo.findById.mockResolvedValue(makeWorkspace(SchoolKind.SCHOOL));

    await add();

    expect(assigned()).toEqual([]);
    expect(membershipRepo.findBySchoolAndStudent).not.toHaveBeenCalled();
  });

  it('a teacher added to a tutor\'s group is not a learner\'s notice', async () => {
    schoolRepo.findById.mockResolvedValue(makeWorkspace(SchoolKind.SOLO, MemberRole.TEACHER));

    await add();

    expect(assigned()).toEqual([]);
  });
});

/** Plan 91, 1.8-194: a material attached before the learner joined is said to them too. */
describe('AddGroupMemberHandler — the group’s additional materials', () => {
  it('announces each to the new member after the group itself', async () => {
    const publish = jest.fn<(e: unknown) => Promise<void>>();
    const handler = new AddGroupMemberHandler(
      { findById: async () => makeWorkspace(SchoolKind.SCHOOL) } as never,
      {
        findById: async () => makeGroup({ materials: [{ courseId: 'c-2' }, { courseId: 'c-3' }] }),
        saveWithMember: async () => undefined,
      } as never,
      { publish } as never,
      {} as never,
      {} as never,
    );

    await handler.execute(new AddGroupMemberCommand('owner-1', 's-1', 'g-1', 'student-1'));

    expect(publish.mock.calls.map(([e]) => e)).toMatchObject([
      { eventType: 'school.group.member.added', courseId: 'c-1' },
      { eventType: 'school.group.material.added', userId: 'student-1', courseId: 'c-2', groupStatus: 'active' },
      { eventType: 'school.group.material.added', userId: 'student-1', courseId: 'c-3' },
    ]);
  });
});
