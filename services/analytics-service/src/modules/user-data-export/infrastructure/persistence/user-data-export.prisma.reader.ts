import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * Fields no exported row carries: row and event ids (bookkeeping), the teacher who reviewed or
 * revised (another person's id), and which model and prompt wrote a draft (the platform's, not the
 * learner's).
 */
export const NOT_EXPORTED_FIELDS = ['id', 'eventId', 'reviewedBy', 'revisedBy', 'modelId', 'promptVersion'];

/**
 * What analytics derived about the learner: the same per-learner tables `DeletedUserPrismaEraser`
 * deletes (directory, memberships, enrolments, activity, attempt and atom evidence, mastery, SRS
 * refusals, item progress, the school feed rows the user acted in, review-term rows of their work,
 * weak rules).
 *
 * `event_archive` is not exported: it is a replay copy of other services' events, whose own sections
 * already hold the same facts.
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const byUser = { where: { userId } };
    const [
      directory,
      schoolMemberships,
      groupMemberships,
      enrollments,
      activity,
      attemptEvidence,
      atomEvidence,
      skillMastery,
      srsLimitRefusals,
      itemProgress,
      schoolActivity,
      reviewTermAcceptances,
      weakRules,
    ] = await Promise.all([
      this.prisma.userDirectory.findMany(byUser),
      this.prisma.schoolMembership.findMany(byUser),
      this.prisma.groupMembership.findMany(byUser),
      this.prisma.enrollmentProjection.findMany(byUser),
      this.prisma.progressActivity.findMany({ ...byUser, orderBy: { occurredAt: 'asc' } }),
      this.prisma.attemptEvidence.findMany({ ...byUser, orderBy: { occurredAt: 'asc' } }),
      this.prisma.atomEvidence.findMany({ ...byUser, orderBy: { occurredAt: 'asc' } }),
      this.prisma.skillMastery.findMany(byUser),
      this.prisma.srsLimitRefusal.findMany({ ...byUser, orderBy: { occurredAt: 'asc' } }),
      this.prisma.itemProgress.findMany(byUser),
      this.prisma.schoolActivity.findMany({ where: { actorId: userId }, orderBy: { occurredAt: 'asc' } }),
      this.prisma.reviewTermAcceptance.findMany(byUser),
      this.prisma.weakRuleDaily.findMany({ ...byUser, orderBy: { flaggedAt: 'asc' } }),
    ]);

    return {
      sections: {
        directory: rows(directory),
        schoolMemberships: rows(schoolMemberships),
        groupMemberships: rows(groupMemberships),
        enrollments: rows(enrollments),
        activity: rows(activity),
        attemptEvidence: rows(attemptEvidence),
        atomEvidence: rows(atomEvidence),
        skillMastery: rows(skillMastery),
        srsLimitRefusals: rows(srsLimitRefusals),
        itemProgress: rows(itemProgress),
        schoolActivity: rows(schoolActivity),
        reviewTermAcceptances: rows(reviewTermAcceptances),
        weakRules: rows(weakRules),
      },
      assets: [],
    };
  }
}

/** The projection rows as they are, less `NOT_EXPORTED_FIELDS`. */
function rows<T extends object>(list: T[]): Record<string, unknown>[] {
  return list.map((row) =>
    Object.fromEntries(Object.entries(row).filter(([key]) => !NOT_EXPORTED_FIELDS.includes(key))),
  );
}
