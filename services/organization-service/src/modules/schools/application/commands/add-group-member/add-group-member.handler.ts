import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Inject, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AddGroupMemberCommand } from './add-group-member.command.js';
import {
  SCHOOL_REPOSITORY,
  type ISchoolRepository,
} from '../../../domain/repositories/school.repository.interface.js';
import {
  SCHOOL_GROUP_REPOSITORY,
  type ISchoolGroupRepository,
} from '../../../domain/repositories/school-group.repository.interface.js';
import {
  EVENT_PUBLISHER,
  type IEventPublisher,
} from '../../../../../shared/application/ports/event-publisher.interface.js';
import { SchoolNotFoundException } from '../../../domain/exceptions/school-not-found.exception.js';
import { ForbiddenOperationException } from '../../../domain/exceptions/forbidden-operation.exception.js';
import { MemberRole } from '../../../domain/value-objects/member-role.vo.js';
import { GroupMemberAddedEvent } from '../../../domain/events/group-member-added.event.js';
import { announceGroupMaterials } from '../../services/announce-group-materials.js';
import { GroupAssignedEvent } from '../../../domain/events/group-assigned.event.js';
import {
  SCHOOL_MEMBERSHIP_REPOSITORY,
  type ISchoolMembershipRepository,
} from '../../../domain/repositories/school-membership.repository.interface.js';
import {
  PROFILE_SERVICE_PORT,
  type IProfileServicePort,
} from '../../../../../shared/application/ports/profile-service.interface.js';
import { soloTutorName } from '../../services/solo-tutor-name.js';

@CommandHandler(AddGroupMemberCommand)
export class AddGroupMemberHandler implements ICommandHandler<AddGroupMemberCommand> {
  constructor(
    @Inject(SCHOOL_REPOSITORY) private readonly schoolRepository: ISchoolRepository,
    @Inject(SCHOOL_GROUP_REPOSITORY) private readonly groupRepository: ISchoolGroupRepository,
    @Inject(EVENT_PUBLISHER) private readonly eventPublisher: IEventPublisher,
    @Inject(SCHOOL_MEMBERSHIP_REPOSITORY) private readonly membershipRepository: ISchoolMembershipRepository,
    @Inject(PROFILE_SERVICE_PORT) private readonly profileService: IProfileServicePort,
  ) {}

  async execute(command: AddGroupMemberCommand): Promise<void> {
    const school = await this.schoolRepository.findById(command.schoolId);
    if (!school) throw new SchoolNotFoundException(command.schoolId);

    const actorRole = school.getMemberRole(command.actorId);
    const isOwner = command.actorId === school.ownerId;
    const canManage = isOwner || actorRole === MemberRole.ADMIN || actorRole === MemberRole.TEACHER;
    if (!canManage) {
      throw new ForbiddenOperationException('Only owner, admin, or teacher can manage group members');
    }

    const targetRole = school.getMemberRole(command.userId);
    if (!targetRole) {
      throw new ForbiddenOperationException('User is not a member of this school');
    }

    const group = await this.groupRepository.findById(command.groupId);
    if (!group || group.isDeleted || group.schoolId !== command.schoolId) {
      throw new NotFoundException(`Group ${command.groupId} not found`);
    }

    await this.groupRepository.saveWithMember(group, command.userId, randomUUID());

    await this.eventPublisher.publish(
      new GroupMemberAddedEvent(
        randomUUID(),
        command.schoolId,
        command.groupId,
        command.userId,
        group.courseId ?? null,
        group.status,
        new Date().toISOString(),
      ),
    );
    await announceGroupMaterials(this.eventPublisher, group, command.userId);

    // A tutor putting a learner into one of their groups is the learner's news (plan 91,
    // 1.8-49) — a school says it through placement (assign-membership-group), a SOLO
    // workspace has no placement, so it is said here. Only an active learner: one still in
    // the pipeline is being placed, and placement announces itself. The hidden default
    // group is never named.
    if (school.isSolo && targetRole === MemberRole.STUDENT && !group.isDefault) {
      const membership = await this.membershipRepository.findBySchoolAndStudent(school.id, command.userId);
      if (membership?.status === 'active') {
        await this.eventPublisher.publish(
          new GroupAssignedEvent(
            randomUUID(),
            membership.id,
            school.id,
            school.name,
            command.userId,
            group.id,
            group.name,
            school.kind,
            await soloTutorName(school, this.profileService),
          ),
        );
      }
    }
  }
}
