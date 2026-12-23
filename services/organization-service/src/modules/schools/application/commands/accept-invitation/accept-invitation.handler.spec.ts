import { jest } from '@jest/globals';
import { AcceptInvitationHandler } from './accept-invitation.handler.js';
import { AcceptInvitationCommand } from './accept-invitation.command.js';
import { School } from '../../../domain/entities/school.entity.js';
import { SchoolInvitation } from '../../../domain/entities/school-invitation.entity.js';
import { SchoolGroup } from '../../../domain/entities/school-group.entity.js';
import { InvitationStatus } from '../../../domain/value-objects/invitation-status.vo.js';
import { MemberRole } from '../../../domain/value-objects/member-role.vo.js';
import { GroupAssignedEvent } from '../../../domain/events/group-assigned.event.js';
import { GroupMemberAddedEvent } from '../../../domain/events/group-member-added.event.js';
import { SeatsExhaustedException } from '../../../domain/exceptions/seats-exhausted.exception.js';
import type { SeatUsage } from '../../../domain/value-objects/seat-policy.vo.js';
import { SchoolNotActiveException } from '../../../domain/exceptions/school-not-active.exception.js';
import { SchoolType } from '../../../domain/value-objects/school-type.vo.js';
import { SchoolKind } from '../../../domain/value-objects/school-kind.vo.js';

function makeSchool(): School {
  return School.create({ id: 's-1', name: 'Test School', slug: 'test-school', ownerId: 'owner-1' }, 'evt-1');
}

function makeInvitation(overrides: { targetGroupId?: string | null } = {}): SchoolInvitation {
  return SchoolInvitation.create({
    id: 'inv-1',
    schoolId: 's-1',
    email: 'student@example.com',
    role: MemberRole.STUDENT,
    kind: 'register',
    targetGroupId: overrides.targetGroupId ?? null,
    token: 'tok-1',
    status: InvitationStatus.PENDING,
    expiresAt: new Date(Date.now() + 60_000),
    lastSentAt: new Date(),
    resendCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

function makeGroup(
  overrides: { id?: string; isDeleted?: boolean; schoolId?: string; isDefault?: boolean; name?: string } = {},
): SchoolGroup {
  return {
    id: overrides.id ?? 'g-1',
    name: overrides.name ?? 'Group A',
    schoolId: overrides.schoolId ?? 's-1',
    isDeleted: overrides.isDeleted ?? false,
    isDefault: overrides.isDefault ?? false,
    materials: [],
  } as unknown as SchoolGroup;
}

function makeSoloWorkspace(): School {
  return School.create(
    { id: 's-1', name: 'My students', slug: 'solo-owner-1', ownerId: 'owner-1', kind: SchoolKind.SOLO },
    'evt-1',
  );
}

/** The two learner notices a call published, by event type. */
function notices(publish: jest.Mock): Array<Record<string, unknown>> {
  return publish.mock.calls
    .map(([event]) => event as Record<string, unknown>)
    .filter((e) => e.eventType === 'school.enrollment.approved' || e.eventType === 'school.enrollment.group_assigned');
}

describe('AcceptInvitationHandler', () => {
  let schoolRepo: { findById: jest.Mock<() => Promise<School | null>>; save: jest.Mock<() => Promise<void>> };
  let invitationRepo: { findByToken: jest.Mock<() => Promise<SchoolInvitation | null>>; save: jest.Mock<() => Promise<void>> };
  let groupRepo: {
    findById: jest.Mock<() => Promise<SchoolGroup | null>>;
    findBySchoolId: jest.Mock<() => Promise<SchoolGroup[]>>;
    saveWithMember: jest.Mock<() => Promise<void>>;
  };
  let membershipRepo: { findBySchoolAndStudent: jest.Mock<() => Promise<null>>; save: jest.Mock<() => Promise<void>> };
  let eventPublisher: { publish: jest.Mock<() => Promise<void>> };
  let profileService: { getProfileSummary: jest.Mock<() => Promise<null>> };
  let tokenService: { verify: jest.Mock<() => { email: string }> };
  let prisma: { schoolMember: { findUnique: jest.Mock }; schoolTeacher: { upsert: jest.Mock }; schoolMemberPermission: { upsert: jest.Mock } };
  let seatGate: { claim: jest.Mock<() => Promise<SeatUsage | null>> };
  let handler: AcceptInvitationHandler;

  beforeEach(() => {
    schoolRepo = { findById: jest.fn(), save: jest.fn() };
    invitationRepo = { findByToken: jest.fn(), save: jest.fn() };
    groupRepo = { findById: jest.fn(), findBySchoolId: jest.fn(), saveWithMember: jest.fn() };
    groupRepo.findBySchoolId.mockResolvedValue([]);
    membershipRepo = { findBySchoolAndStudent: jest.fn(), save: jest.fn() };
    eventPublisher = { publish: jest.fn() };
    profileService = { getProfileSummary: jest.fn() };
    tokenService = { verify: jest.fn() };
    seatGate = { claim: jest.fn<() => Promise<SeatUsage | null>>() };
    seatGate.claim.mockResolvedValue({ used: 5, limit: 5, ceiling: 6, state: 'ok' });
    prisma = {
      schoolMember: { findUnique: jest.fn() },
      schoolTeacher: { upsert: jest.fn() },
      schoolMemberPermission: { upsert: jest.fn() },
    };

    profileService.getProfileSummary.mockResolvedValue(null);
    tokenService.verify.mockReturnValue({ email: 'student@example.com' });
    schoolRepo.findById.mockResolvedValue(makeSchool());
    membershipRepo.findBySchoolAndStudent.mockResolvedValue(null);

    handler = new AcceptInvitationHandler(
      schoolRepo as never,
      invitationRepo as never,
      groupRepo as never,
      membershipRepo as never,
      eventPublisher as never,
      profileService as never,
      tokenService as never,
      prisma as never,
      seatGate as never,
    );
  });

  // Plan 90, phase 5: accepted by token, so no path guard sees the school — the aggregate refuses.
  it.each(['suspended', 'closed'] as const)('a %s school takes nobody in by invitation', async (status) => {
    const now = new Date();
    schoolRepo.findById.mockResolvedValue(
      School.rehydrate({
        id: 's-1', name: 'Test School', slug: 'test-school', ownerId: 'owner-1', type: SchoolType.ONLINE,
        isActive: false, createdAt: now, updatedAt: now, members: [], requireTutorReviewForSelfPaced: false,
        lifecycle: { status, closesAt: null, purgeAt: null },
      }),
    );
    invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-1' }));

    await expect(
      handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1')),
    ).rejects.toMatchObject({ constructor: SchoolNotActiveException, status });
    expect(seatGate.claim).not.toHaveBeenCalled();
    expect(invitationRepo.save).not.toHaveBeenCalled();
    expect(schoolRepo.save).not.toHaveBeenCalled();
  });

  it('skips the new membership straight to active when the invite carries a target group', async () => {
    invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-1' }));
    groupRepo.findById.mockResolvedValue(makeGroup());

    await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

    expect(groupRepo.saveWithMember).toHaveBeenCalledWith(expect.objectContaining({ id: 'g-1' }), 'student-1', expect.any(String));
    expect(membershipRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }));
    expect(eventPublisher.publish).toHaveBeenCalledWith(expect.any(GroupAssignedEvent));
  });

  /**
   * The roster event, not the pipeline one: without it the learner joins a group whose
   * entitlements, enrolment and analytics projections never hear about them.
   */
  it('announces the learner joining the group, like add-group-member does', async () => {
    invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-1' }));
    groupRepo.findById.mockResolvedValue(makeGroup());

    await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

    expect(eventPublisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'school.group.member.added',
        groupId: 'g-1',
        userId: 'student-1',
      }),
    );
  });

  it('leaves the membership at onboarding when the invite has no target group', async () => {
    invitationRepo.findByToken.mockResolvedValue(makeInvitation());

    await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

    expect(groupRepo.saveWithMember).not.toHaveBeenCalled();
    expect(membershipRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'onboarding' }));
    expect(eventPublisher.publish).not.toHaveBeenCalledWith(expect.any(GroupAssignedEvent));
    expect(eventPublisher.publish).not.toHaveBeenCalledWith(expect.any(GroupMemberAddedEvent));
  });

  it('does not touch membership status when the target group no longer exists', async () => {
    invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-deleted' }));
    groupRepo.findById.mockResolvedValue(null);

    await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

    expect(groupRepo.saveWithMember).not.toHaveBeenCalled();
    expect(membershipRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'onboarding' }));
  });

  /**
   * Plan 91, 1.8-49: a tutor's learner applied for nothing and is placed by nobody, and the
   * workspace's hidden default group carries the workspace's own name ("My students").
   */
  describe('a tutor\'s workspace (SOLO)', () => {
    beforeEach(() => {
      schoolRepo.findById.mockResolvedValue(makeSoloWorkspace());
      profileService.getProfileSummary.mockImplementation((async (userId: string) =>
        userId === 'owner-1' ? { userId, name: 'Kari Nordmann', email: null, avatarUrl: null } : null) as never);
    });

    it('into the default group: one notice naming the tutor, the group is not named', async () => {
      invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-1' }));
      groupRepo.findById.mockResolvedValue(makeGroup({ isDefault: true, name: 'My students' }));

      await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

      expect(notices(eventPublisher.publish)).toEqual([
        expect.objectContaining({ eventType: 'school.enrollment.approved', schoolKind: 'SOLO', tutorName: 'Kari Nordmann' }),
      ]);
      // The roster still hears about the default group — only the learner's notice is spared.
      expect(eventPublisher.publish).toHaveBeenCalledWith(expect.any(GroupMemberAddedEvent));
    });

    it('into a real group: one notice naming the group and the tutor', async () => {
      invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-1' }));
      groupRepo.findById.mockResolvedValue(makeGroup({ name: 'Probe 91' }));

      await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

      expect(notices(eventPublisher.publish)).toEqual([
        expect.objectContaining({
          eventType: 'school.enrollment.group_assigned',
          groupName: 'Probe 91',
          schoolKind: 'SOLO',
          tutorName: 'Kari Nordmann',
        }),
      ]);
    });

    // Plan 91, 1.8-52: a workspace has no placement pipeline, so "no group" would be forever.
    it('an invitation without a group places the learner in the default group, active', async () => {
      invitationRepo.findByToken.mockResolvedValue(makeInvitation());
      const defaultGroup = makeGroup({ id: 'g-default', isDefault: true, name: 'My students' });
      groupRepo.findBySchoolId.mockResolvedValue([makeGroup({ id: 'g-2', name: 'Probe 91' }), defaultGroup]);

      await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

      expect(groupRepo.saveWithMember).toHaveBeenCalledWith(defaultGroup, 'student-1', expect.any(String));
      expect(membershipRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }));
      expect(eventPublisher.publish).toHaveBeenCalledWith(expect.objectContaining({ groupId: 'g-default' }));
      expect(notices(eventPublisher.publish)).toEqual([
        expect.objectContaining({ eventType: 'school.enrollment.approved', schoolKind: 'SOLO', tutorName: 'Kari Nordmann' }),
      ]);
    });

    it.each([
      ['deleted', makeGroup({ isDeleted: true, name: 'Old' })],
      ['of another school', makeGroup({ schoolId: 's-other', name: 'Foreign' })],
    ])('a %s target group falls back to the default group', async (_label, target) => {
      invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-1' }));
      groupRepo.findById.mockResolvedValue(target);
      const defaultGroup = makeGroup({ id: 'g-default', isDefault: true, name: 'My students' });
      groupRepo.findBySchoolId.mockResolvedValue([defaultGroup]);

      await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

      expect(groupRepo.saveWithMember).toHaveBeenCalledWith(defaultGroup, 'student-1', expect.any(String));
      expect(membershipRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }));
    });

    it('a deleted default group is not used', async () => {
      invitationRepo.findByToken.mockResolvedValue(makeInvitation());
      groupRepo.findBySchoolId.mockResolvedValue([makeGroup({ id: 'g-default', isDefault: true, isDeleted: true })]);

      await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

      expect(groupRepo.saveWithMember).not.toHaveBeenCalled();
      expect(membershipRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'onboarding' }));
    });

    it('a tutor without a display name is not named by their id', async () => {
      profileService.getProfileSummary.mockResolvedValue({ userId: 'owner-1', name: 'owner-1', email: null, avatarUrl: null } as never);
      invitationRepo.findByToken.mockResolvedValue(makeInvitation());

      await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

      expect(notices(eventPublisher.publish)).toEqual([
        expect.objectContaining({ eventType: 'school.enrollment.approved', schoolKind: 'SOLO', tutorName: null }),
      ]);
    });
  });

  it('a school still sends both notices, without the tutor fields', async () => {
    invitationRepo.findByToken.mockResolvedValue(makeInvitation({ targetGroupId: 'g-1' }));
    groupRepo.findById.mockResolvedValue(makeGroup());

    await handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1'));

    const sent = notices(eventPublisher.publish);
    expect(sent.map((e) => e.eventType)).toEqual(['school.enrollment.approved', 'school.enrollment.group_assigned']);
    expect(sent.every((e) => e.schoolKind === 'SCHOOL' && e.tutorName === null)).toBe(true);
  });

  describe('student seats (plan 90, phase 4)', () => {
    it('a learner takes a seat and the answer carries it', async () => {
      invitationRepo.findByToken.mockResolvedValue(makeInvitation());

      await expect(
        handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1')),
      ).resolves.toEqual({ seats: { used: 5, limit: 5, ceiling: 6, state: 'ok' } });
      expect(seatGate.claim).toHaveBeenCalledWith('s-1', expect.objectContaining({ kind: 'insert', userId: 'student-1' }));
    });

    it('no seat → SEATS_EXHAUSTED, the invitation stays pending and nothing is written', async () => {
      const invitation = makeInvitation({ targetGroupId: 'g-1' });
      invitationRepo.findByToken.mockResolvedValue(invitation);
      groupRepo.findById.mockResolvedValue(makeGroup());
      seatGate.claim.mockRejectedValue(
        new SeatsExhaustedException('s-1', { used: 6, limit: 5, ceiling: 6, state: 'full' }),
      );

      await expect(
        handler.execute(new AcceptInvitationCommand('student-1', 'student@example.com', 'tok-1')),
      ).rejects.toBeInstanceOf(SeatsExhaustedException);
      expect(invitation.isPending()).toBe(true);
      expect(invitationRepo.save).not.toHaveBeenCalled();
      expect(schoolRepo.save).not.toHaveBeenCalled();
      expect(groupRepo.saveWithMember).not.toHaveBeenCalled();
      expect(membershipRepo.save).not.toHaveBeenCalled();
      expect(eventPublisher.publish).not.toHaveBeenCalled();
    });

    it('staff take no seat', async () => {
      const invitation = SchoolInvitation.create({
        id: 'inv-2',
        schoolId: 's-1',
        email: 'student@example.com',
        role: MemberRole.SCHEDULER,
        kind: 'register',
        targetGroupId: null,
        token: 'tok-1',
        status: InvitationStatus.PENDING,
        expiresAt: new Date(Date.now() + 60_000),
        lastSentAt: new Date(),
        resendCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      invitationRepo.findByToken.mockResolvedValue(invitation);

      await expect(
        handler.execute(new AcceptInvitationCommand('staff-1', 'student@example.com', 'tok-1')),
      ).resolves.toEqual({ seats: null });
      expect(seatGate.claim).not.toHaveBeenCalled();
    });
  });
});
