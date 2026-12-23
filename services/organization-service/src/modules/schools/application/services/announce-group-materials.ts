import { randomUUID } from 'crypto';
import type { IEventPublisher } from '../../../../shared/application/ports/event-publisher.interface.js';
import type { SchoolGroup } from '../../domain/entities/school-group.entity.js';
import { GroupMaterialAddedEvent } from '../../domain/events/group-material-added.event.js';

/**
 * The group's additional materials, said to a learner who has just joined it (plan 91, 1.8-194).
 * `school.group.member.added` names the main course only, and attaching a material announces it to
 * the members of that moment — without this a later member gets neither access nor an enrolment.
 */
export async function announceGroupMaterials(
  publisher: IEventPublisher,
  group: SchoolGroup,
  userId: string,
): Promise<void> {
  for (const material of group.materials) {
    await publisher.publish(
      new GroupMaterialAddedEvent(
        randomUUID(),
        group.schoolId,
        group.id,
        userId,
        material.courseId,
        group.status,
      ),
    );
  }
}
