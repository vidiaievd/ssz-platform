import { Injectable, NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { StudentAccessService } from '../../student-analytics/student-access.service.js';
import { WeakRulesReader } from '../weak-rules.reader.js';
import { GetGroupWeakRulesQuery, GetStudentWeakRulesQuery } from './weak-rules.queries.js';
import type { WeakRulesResponseDto } from '../dto/weak-rules-response.dto.js';

/**
 * Weak rules of a group — the rules its learners' work was flagged on (plan 85, step 10).
 * Access is membership of the group's school and no finer, as on the group's other routes.
 * A group with no course reads across the learners' flagged work of every course each of them
 * takes through the school: the signal exists without a group course, and hiding it would say the
 * group has no weak rules. Work outside the school's courses stays the learner's (plan 101, OQ-180).
 */
@QueryHandler(GetGroupWeakRulesQuery)
@Injectable()
export class GetGroupWeakRulesHandler
  implements IQueryHandler<GetGroupWeakRulesQuery, WeakRulesResponseDto>
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: WeakRulesReader,
  ) {}

  async execute(query: GetGroupWeakRulesQuery): Promise<WeakRulesResponseDto> {
    const group = await this.prisma.groupDirectory.findUnique({ where: { groupId: query.groupId } });
    if (!group) throw new NotFoundException('Group not found');

    const viewer = await this.prisma.schoolMembership.findUnique({
      where: { schoolId_userId: { schoolId: group.schoolId, userId: query.viewerUserId } },
    });
    if (!viewer) throw new NotFoundException('Group not found');

    const roster = await this.prisma.groupMembership.findMany({
      where: { groupId: query.groupId },
      select: { userId: true },
    });

    const enrollments = await this.prisma.enrollmentProjection.findMany({
      where: { schoolId: group.schoolId, userId: { in: roster.map((row) => row.userId) } },
      select: { userId: true, containerId: true },
    });

    return this.reader.read({
      learners: roster.map(({ userId }) => ({
        userId,
        courseIds: enrollments.filter((row) => row.userId === userId).map((row) => row.containerId),
      })),
      courseId: group.courseId,
      window: query.window,
      locale: query.locale,
    });
  }
}

/** Weak rules of one learner — for their teacher, and for themselves. */
@QueryHandler(GetStudentWeakRulesQuery)
@Injectable()
export class GetStudentWeakRulesHandler
  implements IQueryHandler<GetStudentWeakRulesQuery, WeakRulesResponseDto>
{
  constructor(
    private readonly access: StudentAccessService,
    private readonly reader: WeakRulesReader,
  ) {}

  async execute(query: GetStudentWeakRulesQuery): Promise<WeakRulesResponseDto> {
    const courseIds = await this.access.visibleCourses(query.studentId, query.viewerUserId);
    return this.reader.read({
      learners: [{ userId: query.studentId, courseIds }],
      courseId: query.courseId,
      window: query.window,
      locale: query.locale,
    });
  }
}
