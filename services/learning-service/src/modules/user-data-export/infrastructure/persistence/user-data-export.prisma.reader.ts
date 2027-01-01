import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * The same rows `DeletedUserPrismaEraser` deletes: enrolments and assignments (soft-deleted too —
 * the row is the data), progress, SRS cards, can-do marks and grammar-rule flags. Enrolment and
 * assignment ids stay — exercise-engine's attempts point at them; other row ids are left out, and so
 * is the teacher who assigned (another person's id).
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const [enrollments, assignments, progress, srsCards, canDo, atomFlags] = await Promise.all([
      this.prisma.enrollment.findMany({ where: { userId }, orderBy: { enrolledAt: 'asc' } }),
      this.prisma.assignment.findMany({ where: { assigneeId: userId }, orderBy: { assignedAt: 'asc' } }),
      this.prisma.userProgress.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.srsReviewCard.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.canDoProgress.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.atomFlag.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    ]);

    return {
      sections: {
        enrollments: enrollments.map((e) => ({
          id: e.id,
          containerId: e.containerId,
          schoolId: e.schoolId,
          status: e.status,
          enrolledAt: e.enrolledAt,
          completedAt: e.completedAt,
          unenrolledAt: e.unenrolledAt,
          unenrollReason: e.unenrollReason,
          deletedAt: e.deletedAt,
        })),
        assignments: assignments.map((a) => ({
          id: a.id,
          schoolId: a.schoolId,
          groupId: a.groupId,
          contentType: a.contentType,
          contentId: a.contentId,
          status: a.status,
          assignedAt: a.assignedAt,
          dueAt: a.dueAt,
          completedAt: a.completedAt,
          cancelledAt: a.cancelledAt,
          cancelledReason: a.cancelledReason,
          notes: a.notes,
          deletedAt: a.deletedAt,
        })),
        progress: progress.map((p) => ({
          contentType: p.contentType,
          contentId: p.contentId,
          status: p.status,
          attemptsCount: p.attemptsCount,
          lastAttemptAt: p.lastAttemptAt,
          timeSpentSeconds: p.timeSpentSeconds,
          score: p.score,
          completedAt: p.completedAt,
          needsReviewSince: p.needsReviewSince,
          reviewResolvedAt: p.reviewResolvedAt,
          completedByAi: p.completedByAi,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        })),
        srsCards: srsCards.map((c) => ({
          contentType: c.contentType,
          contentId: c.contentId,
          track: c.track,
          state: c.state,
          dueAt: c.dueAt,
          stability: c.stability,
          difficulty: c.difficulty,
          elapsedDays: c.elapsedDays,
          scheduledDays: c.scheduledDays,
          reps: c.reps,
          lapses: c.lapses,
          learningSteps: c.learningSteps,
          lastReviewedAt: c.lastReviewedAt,
          lastRecalledAt: c.lastRecalledAt,
          lastRecallMissedAt: c.lastRecallMissedAt,
          pausedBySchoolId: c.pausedBySchoolId,
          stateBeforePause: c.stateBeforePause,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        })),
        canDo: canDo.map((c) => ({
          descriptorId: c.descriptorId,
          status: c.status,
          achievedAt: c.achievedAt,
          selfAssessed: c.selfAssessed,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        })),
        grammarRuleFlags: atomFlags.map((f) => ({
          exerciseId: f.exerciseId,
          attemptId: f.attemptId,
          atomType: f.atomType,
          atomId: f.atomId,
          source: f.source,
          inExerciseTargets: f.inExerciseTargets,
          outcome: f.outcome,
          flaggedOn: f.flaggedOn,
          schoolId: f.schoolId,
          containerId: f.containerId,
          groupId: f.groupId,
          createdAt: f.createdAt,
        })),
      },
      assets: [],
    };
  }
}
