import { randomUUID } from 'crypto';
import type { IEventPublisher } from '../../../../shared/application/ports/event-publisher.interface.js';
import type { ISchoolGroupRepository } from '../../domain/repositories/school-group.repository.interface.js';
import { GroupMaterialRemovedEvent } from '../../domain/events/group-material-removed.event.js';
import { GroupMemberRemovedEvent } from '../../domain/events/group-member-removed.event.js';

export interface LeftGroup {
  id: string;
  schoolId: string;
  courseId?: string | null;
  materials: ReadonlyArray<{ courseId: string }>;
}

/**
 * The courses a learner's groups still teach them, in any school. A removal is announced only for
 * what is not among these: content-service holds one grant per learner and course and takes it
 * back on the word of the announcement (plan 91, 1.8-195). Read it after the change is saved.
 */
export async function coursesStillTaught(
  groups: ISchoolGroupRepository,
  userId: string,
): Promise<ReadonlySet<string>> {
  return new Set((await groups.findTaughtCourses(null, [userId])).get(userId) ?? []);
}

/** A learner has left a group: the membership, and each additional material that went with it. */
export async function announceGroupDeparture(
  publisher: IEventPublisher,
  groups: ISchoolGroupRepository,
  group: LeftGroup,
  userId: string,
): Promise<void> {
  const kept = await coursesStillTaught(groups, userId);
  const lost = (courseId: string | null | undefined) =>
    courseId && !kept.has(courseId) ? courseId : null;

  await publisher.publish(
    new GroupMemberRemovedEvent(randomUUID(), group.schoolId, group.id, userId, lost(group.courseId)),
  );
  for (const material of group.materials) {
    if (!lost(material.courseId)) continue;
    await publisher.publish(
      new GroupMaterialRemovedEvent(randomUUID(), group.schoolId, group.id, userId, material.courseId),
    );
  }
}
