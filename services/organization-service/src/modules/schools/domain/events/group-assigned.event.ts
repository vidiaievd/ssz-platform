import type { IDomainEvent } from '../../../../shared/domain/domain-event.interface.js';
import type { SchoolKind } from '../value-objects/school-kind.vo.js';

export class GroupAssignedEvent implements IDomainEvent {
  readonly eventId: string;
  readonly eventType = 'school.enrollment.group_assigned';
  readonly occurredAt: Date;

  constructor(
    eventId: string,
    readonly membershipId: string,
    readonly schoolId: string,
    readonly schoolName: string,
    readonly studentId: string,
    readonly groupId: string,
    readonly groupName: string,
    // A SOLO workspace is never called a school (plan 91, 1.8-49): the learner's notice
    // names the tutor instead, so both travel with the event.
    readonly schoolKind: SchoolKind = 'SCHOOL',
    readonly tutorName: string | null = null,
  ) {
    this.eventId = eventId;
    this.occurredAt = new Date();
  }
}
