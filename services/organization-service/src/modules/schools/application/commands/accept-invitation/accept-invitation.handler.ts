import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AcceptInvitationCommand } from './accept-invitation.command.js';
import {
  SCHOOL_REPOSITORY,
  type ISchoolRepository,
} from '../../../domain/repositories/school.repository.interface.js';
import {
  SCHOOL_INVITATION_REPOSITORY,
  type ISchoolInvitationRepository,
} from '../../../domain/repositories/school-invitation.repository.interface.js';
import {
  EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../../../../shared/application/ports/event-publisher.interface.js';
import { InvitationNotFoundException } from '../../../domain/exceptions/invitation-not-found.exception.js';
import { ForbiddenOperationException } from '../../../domain/exceptions/forbidden-operation.exception.js';
import { InvitationExpiredException } from '../../../domain/exceptions/invitation-expired.exception.js';
import { InvitationRevokedException } from '../../../domain/exceptions/invitation-revoked.exception.js';
import { SchoolNotFoundException } from '../../../domain/exceptions/school-not-found.exception.js';
import { SchoolMember } from '../../../domain/entities/school-member.entity.js';
import { SchoolMembership } from '../../../domain/entities/school-membership.entity.js';
import {
  SCHOOL_MEMBERSHIP_REPOSITORY,
  type ISchoolMembershipRepository,
} from '../../../domain/repositories/school-membership.repository.interface.js';
import { MemberRole } from '../../../domain/value-objects/member-role.vo.js';
import { UserPlatformRoleAssignedEvent } from '../../../domain/events/user-platform-role-assigned.event.js';
import { SchoolTeacherAcceptedEvent } from '../../../domain/events/school-teacher-accepted.event.js';
import { EnrollmentApprovedEvent } from '../../../domain/events/enrollment-approved.event.js';
import { GroupAssignedEvent } from '../../../domain/events/group-assigned.event.js';
import { GroupMemberAddedEvent } from '../../../domain/events/group-member-added.event.js';
import { announceGroupMaterials } from '../../services/announce-group-materials.js';
import { InvitationTokenService } from '../../../infrastructure/invitation-token.service.js';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { SchoolGroup } from '../../../domain/entities/school-group.entity.js';
import {
  SCHOOL_GROUP_REPOSITORY,
  type ISchoolGroupRepository,
} from '../../../domain/repositories/school-group.repository.interface.js';
import {
  PROFILE_SERVICE_PORT,
  type IProfileServicePort,
} from '../../../../../shared/application/ports/profile-service.interface.js';

import { StudentSeatGate } from '../../services/student-seat-gate.service.js';
import { soloTutorName } from '../../services/solo-tutor-name.js';
import type { AddMemberResult } from '../add-member/add-member.handler.js';
import type { SeatUsage } from '../../../domain/value-objects/seat-policy.vo.js';

const ROLES_REQUIRING_STUDENT: ReadonlySet<MemberRole> = new Set([MemberRole.STUDENT]);

@CommandHandler(AcceptInvitationCommand)
export class AcceptInvitationHandler implements ICommandHandler<AcceptInvitationCommand, AddMemberResult> {
  constructor(
    @Inject(SCHOOL_REPOSITORY) private readonly schoolRepository: ISchoolRepository,
    @Inject(SCHOOL_INVITATION_REPOSITORY)
    private readonly invitationRepository: ISchoolInvitationRepository,
    @Inject(SCHOOL_GROUP_REPOSITORY) private readonly groupRepository: ISchoolGroupRepository,
    @Inject(SCHOOL_MEMBERSHIP_REPOSITORY) private readonly membershipRepository: ISchoolMembershipRepository,
    @Inject(EVENT_PUBLISHER) private readonly eventPublisher: IEventPublisher,
    @Inject(PROFILE_SERVICE_PORT) private readonly profileService: IProfileServicePort,
    private readonly tokenService: InvitationTokenService,
    private readonly prisma: PrismaService,
    private readonly seatGate: StudentSeatGate,
  ) {}

  async execute(command: AcceptInvitationCommand): Promise<AddMemberResult> {
    let decoded: ReturnType<InvitationTokenService['verify']>;
    try {
      decoded = this.tokenService.verify(command.token);
    } catch {
      throw new ForbiddenOperationException('Invitation token is invalid or has expired');
    }

    if (decoded.email.toLowerCase() !== command.actorEmail.toLowerCase()) {
      throw new ForbiddenOperationException('This invitation was sent to a different email address');
    }

    const invitation = await this.invitationRepository.findByToken(command.token);
    if (!invitation) throw new InvitationNotFoundException(command.token);

    if (invitation.isRevoked()) {
      throw new InvitationRevokedException(invitation.id);
    }

    if (invitation.isExpired() || !invitation.isPending()) {
      if (!invitation.isAccepted()) {
        invitation.expire();
        await this.invitationRepository.save(invitation);
      }
      throw new InvitationExpiredException(invitation.id);
    }

    const school = await this.schoolRepository.findById(invitation.schoolId);
    if (!school) throw new SchoolNotFoundException(invitation.schoolId);
    // Read only unless active (plan 90, phase 5) — reached by token or from the tutor's routes too.
    school.assertWritable();

    // Snapshot the display name/avatar once at creation time — kept in sync
    // afterwards via profile.updated events (see ProfileUpdatedConsumer). Falls
    // back to the inviter-supplied name if profile-service has nothing yet
    // (registration and profile creation can race with invitation acceptance).
    const profileSummary = await this.profileService.getProfileSummary(command.actorId);
    const invitedName = [invitation.firstName, invitation.lastName].filter(Boolean).join(' ').trim();

    const member = SchoolMember.create({
      id: randomUUID(),
      schoolId: school.id,
      userId: command.actorId,
      role: invitation.role,
      joinedAt: new Date(),
      name: profileSummary?.name ?? (invitedName || null),
      avatarUrl: profileSummary?.avatarUrl ?? null,
    });

    school.addMember(member, school.ownerId, randomUUID());

    // A learner takes a seat (plan 90, phase 4). No seat → SEATS_EXHAUSTED and the invitation
    // stays pending, so the learner can accept it once the school has room.
    let seats: SeatUsage | null = null;
    if (invitation.role === MemberRole.STUDENT) {
      seats = await this.seatGate.claim(school.id, {
        kind: 'insert',
        memberId: member.id,
        userId: member.userId,
        joinedAt: member.joinedAt,
        name: member.name,
        avatarUrl: member.avatarUrl,
      });
    }

    invitation.accept();

    await this.schoolRepository.save(school);
    await this.invitationRepository.save(invitation);

    for (const event of school.getDomainEvents()) {
      await this.eventPublisher.publish(event);
    }
    school.clearDomainEvents();

    if (invitation.role === MemberRole.TEACHER) {
      await this.eventPublisher.publish(
        new UserPlatformRoleAssignedEvent(randomUUID(), command.actorId, 'Teacher'),
      );
      await this.eventPublisher.publish(
        new SchoolTeacherAcceptedEvent(
          randomUUID(),
          command.actorId,
          school.id,
          invitation.teacherLanguages ?? null,
          invitation.firstName ?? null,
          invitation.lastName ?? null,
        ),
      );
    }

    if (ROLES_REQUIRING_STUDENT.has(invitation.role)) {
      await this.eventPublisher.publish(
        new UserPlatformRoleAssignedEvent(randomUUID(), command.actorId, 'Student'),
      );

      // An invited student has no public-apply membership yet — create or
      // activate it here so the dashboard's "am I a member of this school"
      // check (which reads SchoolMembership, not SchoolMember) reflects reality.
      let membership = await this.membershipRepository.findBySchoolAndStudent(school.id, command.actorId);
      if (!membership) {
        membership = SchoolMembership.create({
          id: randomUUID(),
          schoolId: school.id,
          studentId: command.actorId,
          source: 'invite',
        });
      }
      if (membership.canTransitionTo('onboarding')) {
        membership.transitionTo('onboarding');
      }

      // School pre-selected a group for this invite (e.g. teacher inviting into
      // their own class) — placement is already decided, so skip straight past
      // onboarding/placement-review to active rather than leaving the student
      // stuck mid-pipeline while their group roster row already exists. A tutor's
      // learner always has a group: the workspace's default one when none was named.
      let assignedGroup: SchoolGroup | null = null;
      const group = await this.placementGroup(school.id, school.isSolo, invitation.targetGroupId);
      if (group) {
        await this.groupRepository.saveWithMember(group, command.actorId, randomUUID());
        assignedGroup = group;

        // The same event `add-group-member` sends, because the same thing happened.
        // Without it an invited learner joins a group no neighbour hears about: no
        // entitlement to the group's materials (content-service), no enrolment in its
        // course (learning-service), and nothing in the group projections analytics
        // reads. `school.enrollment.group_assigned` below is about the membership
        // pipeline, not about the roster.
        await this.eventPublisher.publish(
          new GroupMemberAddedEvent(
            randomUUID(),
            school.id,
            group.id,
            command.actorId,
            group.courseId ?? null,
            group.status,
            new Date().toISOString(),
          ),
        );
        await announceGroupMaterials(this.eventPublisher, group, command.actorId);

        if (membership.canTransitionTo('placement-review')) {
          membership.transitionTo('placement-review');
        }
        if (membership.canTransitionTo('active')) {
          membership.transitionTo('active');
        }
      }

      await this.membershipRepository.save(membership);

      const placedIn = membership.status === 'active' ? assignedGroup : null;

      if (!school.isSolo) {
        await this.eventPublisher.publish(
          new EnrollmentApprovedEvent(randomUUID(), membership.id, school.id, school.name, command.actorId),
        );
        if (placedIn) {
          await this.eventPublisher.publish(
            new GroupAssignedEvent(
              randomUUID(),
              membership.id,
              school.id,
              school.name,
              command.actorId,
              placedIn.id,
              placedIn.name,
            ),
          );
        }
      } else {
        // A tutor's learner gets one notice, not a school's two (plan 91, 1.8-49): there was no
        // application to approve and no placement to wait for. The workspace's hidden default
        // group is never named — it carries the workspace's own name ("My students") — so
        // only a real group the tutor invited into becomes a "you're in <group>" notice.
        const tutorName = await soloTutorName(school, this.profileService);
        if (placedIn && !placedIn.isDefault) {
          await this.eventPublisher.publish(
            new GroupAssignedEvent(
              randomUUID(),
              membership.id,
              school.id,
              school.name,
              command.actorId,
              placedIn.id,
              placedIn.name,
              school.kind,
              tutorName,
            ),
          );
        } else {
          await this.eventPublisher.publish(
            new EnrollmentApprovedEvent(
              randomUUID(),
              membership.id,
              school.id,
              school.name,
              command.actorId,
              school.kind,
              tutorName,
            ),
          );
        }
      }
    }

    // Materialize teacher workload attrs from invitation into school_teacher.
    if (invitation.role === MemberRole.TEACHER &&
        (invitation.teacherMaxWeeklyHours != null || invitation.teacherEmploymentType != null)) {
      const schoolMember = await (this.prisma as any).schoolMember.findUnique({
        where: { schoolId_userId: { schoolId: school.id, userId: command.actorId } },
      });
      if (schoolMember) {
        await (this.prisma as any).schoolTeacher.upsert({
          where: { schoolId_userId: { schoolId: school.id, userId: command.actorId } },
          create: {
            schoolId: school.id,
            userId: command.actorId,
            memberId: schoolMember.id,
            maxWeeklyHours: invitation.teacherMaxWeeklyHours ?? null,
            employmentType: invitation.teacherEmploymentType ?? null,
            status: 'active',
          },
          update: {
            ...(invitation.teacherMaxWeeklyHours != null && { maxWeeklyHours: invitation.teacherMaxWeeklyHours }),
            ...(invitation.teacherEmploymentType != null && { employmentType: invitation.teacherEmploymentType }),
          },
        });
      }
    }

    // Materialize capability grants for MANAGER role.
    if (invitation.role === MemberRole.MANAGER && invitation.capabilities.length > 0) {
      const schoolMember = await (this.prisma as any).schoolMember.findUnique({
        where: { schoolId_userId: { schoolId: school.id, userId: command.actorId } },
      });
      if (schoolMember) {
        await (this.prisma as any).schoolMemberPermission.upsert({
          where: { schoolId_userId: { schoolId: school.id, userId: command.actorId } },
          create: {
            schoolId: school.id,
            userId: command.actorId,
            memberId: schoolMember.id,
            capabilities: invitation.capabilities,
            updatedAt: new Date(),
          },
          update: {
            capabilities: invitation.capabilities,
            updatedAt: new Date(),
          },
        });
      }
    }

    return { seats };
  }

  /**
   * The group an accepted learner is placed in: the one the invitation names, if it is a live
   * group of this school. A tutor's workspace has no placement pipeline to finish the job
   * later (plan 91, 1.8-52), so a SOLO invitation without a usable group falls back to the
   * workspace's default group — the same place the tutor's own invitation route puts them.
   */
  private async placementGroup(
    schoolId: string,
    isSolo: boolean,
    targetGroupId: string | null | undefined,
  ): Promise<SchoolGroup | null> {
    if (targetGroupId) {
      const group = await this.groupRepository.findById(targetGroupId);
      if (group && !group.isDeleted && group.schoolId === schoolId) return group;
    }
    if (!isSolo) return null;
    const groups = await this.groupRepository.findBySchoolId(schoolId);
    return groups.find((g) => g.isDefault && !g.isDeleted) ?? null;
  }
}
