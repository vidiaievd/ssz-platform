import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * The rows `DeletedUserPrismaEraser` deletes on `auth.user.deleted`: the user's exam scores and the
 * school roles this service copies from organization. Each score carries its exam's date, type and
 * group, so it reads without the timetable.
 *
 * The group's lessons are not exported: they are the school's timetable, not about the user (who
 * attended is a head count, not a list). Left out: row ids and the teacher of the exam (another
 * person's id).
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const [scores, memberships] = await Promise.all([
      this.prisma.lessonScore.findMany({
        where: { studentId: userId },
        include: {
          lesson: {
            select: {
              schoolId: true,
              groupId: true,
              date: true,
              startTime: true,
              type: true,
              status: true,
              contentLessonId: true,
              passMark: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.schoolMembership.findMany({ where: { userId }, orderBy: { schoolId: 'asc' } }),
    ]);

    return {
      sections: {
        examScores: scores.map((s) => ({
          schoolId: s.lesson.schoolId,
          groupId: s.lesson.groupId,
          date: s.lesson.date.toISOString().slice(0, 10),
          startTime: s.lesson.startTime,
          type: s.lesson.type,
          lessonStatus: s.lesson.status,
          contentLessonId: s.lesson.contentLessonId,
          passMark: s.lesson.passMark,
          score: s.score,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
        })),
        schoolRoles: memberships.map((m) => ({ schoolId: m.schoolId, role: m.role })),
      },
      assets: [],
    };
  }
}
