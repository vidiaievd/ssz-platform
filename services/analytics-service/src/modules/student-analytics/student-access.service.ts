import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { OrganizationClient } from '../../infrastructure/http/organization.client.js';

/**
 * Who may read a named learner's numbers.
 *
 * Two callers, one rule. The learner's own screen (§3.6) asks about themselves, and a
 * teacher's screen C asks about somebody in a school they both belong to. Anyone else is
 * answered "not found" rather than "forbidden": whether a given person is a student of a
 * given school is itself the kind of thing this endpoint should not confirm.
 *
 * As on the group routes, this is membership of a shared school and no finer — which
 * teacher may open which learner is checked where the rosters are already loaded
 * (plan 58 §2 F), and the endpoint is knowingly softer than the screen (§4).
 *
 * What may be read is narrower than who may read (plan 101, OQ-180 / OQ-185): a learner's memory
 * of an atom is one across all their courses, so anyone but the learner sees only what was shown in
 * courses a school the two share teaches the learner (OQ-188).
 */
@Injectable()
export class StudentAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organization: OrganizationClient,
  ) {}

  async assertMayRead(studentId: string, viewerUserId: string): Promise<void> {
    if (studentId === viewerUserId) return;

    const schools = await this.prisma.schoolMembership.findMany({
      where: { userId: viewerUserId },
      select: { schoolId: true },
    });
    if (schools.length === 0) throw new NotFoundException('Student not found');

    const shared = await this.prisma.schoolMembership.findFirst({
      where: { userId: studentId, schoolId: { in: schools.map((row) => row.schoolId) } },
      select: { userId: true },
    });
    if (!shared) throw new NotFoundException('Student not found');
  }

  /**
   * The courses whose facts about the learner the viewer may see; `null` — all of them, the
   * learner asking about themselves.
   */
  async visibleCourses(studentId: string, viewerUserId: string): Promise<string[] | null> {
    if (studentId === viewerUserId) return null;
    await this.assertMayRead(studentId, viewerUserId);

    const viewerSchools = await this.prisma.schoolMembership.findMany({
      where: { userId: viewerUserId },
      select: { schoolId: true },
    });
    const studentSchools = await this.prisma.schoolMembership.findMany({
      where: { userId: studentId, schoolId: { in: viewerSchools.map((row) => row.schoolId) } },
      select: { schoolId: true },
    });
    const schoolIds = studentSchools.map((row) => row.schoolId);
    return (await this.coursesThrough(schoolIds, [studentId])).get(studentId) ?? [];
  }

  /**
   * Which courses these schools teach each of these learners: the ones enrolled in through the
   * school, in any status, and the course of every group of the school the learner sits in. The
   * second is needed because an enrolment is not re-filed: who took a course on their own and then
   * joined a group for it keeps an enrolment that names no school (OQ-188). A group's additional
   * materials are asked of organization; unreachable, the answer is the narrower one from here.
   */
  async coursesThrough(schoolIds: string[], userIds: string[]): Promise<Map<string, string[]>> {
    const [enrollments, memberships] = await Promise.all([
      this.prisma.enrollmentProjection.findMany({
        where: { userId: { in: userIds }, schoolId: { in: schoolIds } },
        select: { userId: true, containerId: true },
      }),
      this.prisma.groupMembership.findMany({
        where: { userId: { in: userIds }, schoolId: { in: schoolIds } },
        select: { userId: true, groupId: true },
      }),
    ]);
    const groups = await this.prisma.groupDirectory.findMany({
      // A draft group teaches nobody yet; an archived one did.
      where: { groupId: { in: memberships.map((row) => row.groupId) }, status: { not: 'draft' } },
      select: { groupId: true, courseId: true },
    });
    const courseOfGroup = new Map(groups.map((group) => [group.groupId, group.courseId]));

    const courses = new Map(userIds.map((userId) => [userId, new Set<string>()]));
    for (const row of enrollments) courses.get(row.userId)?.add(row.containerId);
    for (const row of memberships) {
      const courseId = courseOfGroup.get(row.groupId);
      if (courseId) courses.get(row.userId)?.add(courseId);
    }
    const answers = userIds.length === 0
      ? []
      : await Promise.all(schoolIds.map((schoolId) => this.organization.groupCourses(schoolId, userIds)));
    for (const learner of answers.flatMap((answer) => answer ?? [])) {
      for (const courseId of learner.courseIds) courses.get(learner.userId)?.add(courseId);
    }
    return new Map([...courses].map(([userId, set]) => [userId, [...set]]));
  }
}
