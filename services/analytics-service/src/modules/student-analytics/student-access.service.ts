import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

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
 * courses the learner is enrolled in through a school the two share.
 */
@Injectable()
export class StudentAccessService {
  constructor(private readonly prisma: PrismaService) {}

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
   * learner asking about themselves. An enrolment in any status counts: what was proved there stays
   * the school's to see after the course is finished or left.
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
    const enrollments = await this.prisma.enrollmentProjection.findMany({
      where: { userId: studentId, schoolId: { in: studentSchools.map((row) => row.schoolId) } },
      select: { containerId: true },
    });
    return [...new Set(enrollments.map((row) => row.containerId))];
  }
}
