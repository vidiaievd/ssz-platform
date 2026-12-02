import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * The rows `DeletedUserPrismaEraser` deletes on `auth.user.deleted`: group seats, school applications,
 * level history, nudges, a tutor's learner rows, invitations sent to the address, and the schools whose
 * assistant list names the user. The roster is exported for every role (the eraser deletes only the
 * student rows; a staff row is the user's too), and so is an index of the schools the user owns.
 * Each row names its school or group, so the archive reads without the school's data.
 *
 * Left out: row ids, invitation tokens (a live one still opens the invitation), who invited or
 * assessed (another person's id), the name and avatar the roster copies from the profile (the profile
 * section has them). An application keeps what the user filled in (availability, level, age band).
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string, email: string | null): Promise<UserDataExportContent> {
    const byEmail = email ? { email: { equals: email, mode: 'insensitive' as const } } : null;
    const school = { select: { name: true } } as const;
    const [
      roster,
      groupSeats,
      applications,
      levelHistory,
      nudges,
      tutoringSeats,
      schoolInvitations,
      tutoringInvitations,
      assistantSchools,
      ownedSchools,
    ] = await Promise.all([
      this.prisma.schoolMember.findMany({ where: { userId }, include: { school }, orderBy: { joinedAt: 'asc' } }),
      this.prisma.schoolGroupMember.findMany({
        where: { userId },
        include: { group: { select: { schoolId: true, name: true } } },
        orderBy: { addedAt: 'asc' },
      }),
      this.prisma.schoolMembership.findMany({
        where: { studentId: userId },
        include: { school },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.studentLevelHistory.findMany({ where: { studentId: userId }, orderBy: { startedAt: 'asc' } }),
      this.prisma.studentNudge.findMany({ where: { studentId: userId }, orderBy: { lastNudgedAt: 'asc' } }),
      this.prisma.tutoringStudent.findMany({
        where: { userId },
        include: { tutorGroup: { select: { name: true } } },
        orderBy: { joinedAt: 'asc' },
      }),
      byEmail
        ? this.prisma.schoolInvitation.findMany({ where: byEmail, include: { school }, orderBy: { createdAt: 'asc' } })
        : Promise.resolve([]),
      byEmail
        ? this.prisma.tutoringInvitation.findMany({
            where: byEmail,
            include: { tutorGroup: { select: { name: true } } },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
      this.prisma.school.findMany({
        where: { assistantStudentIds: { has: userId } },
        select: { id: true, name: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.school.findMany({
        where: { ownerId: userId },
        select: { id: true, name: true, slug: true, kind: true, status: true, createdAt: true, deletedAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return {
      sections: {
        schoolRoles: roster.map((m) => ({
          schoolId: m.schoolId,
          schoolName: m.school.name,
          role: m.role,
          status: m.status,
          level: m.level,
          joinedAt: m.joinedAt,
        })),
        groupSeats: groupSeats.map((s) => ({
          schoolId: s.group.schoolId,
          groupId: s.groupId,
          groupName: s.group.name,
          role: s.role,
          status: s.status,
          addedAt: s.addedAt,
          exitedAt: s.exitedAt,
        })),
        applications: applications.map((a) => ({
          schoolId: a.schoolId,
          schoolName: a.school.name,
          status: a.status,
          source: a.source,
          language: a.language,
          selfReportedLevel: a.selfReportedLevel,
          availability: a.availability,
          ageBand: a.ageBand,
          blockedReason: a.blockedReason,
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
        })),
        levelHistory: levelHistory.map((l) => ({
          schoolId: l.schoolId,
          groupId: l.groupId,
          level: l.level,
          startedAt: l.startedAt,
          endedAt: l.endedAt,
        })),
        nudges: nudges.map((n) => ({ schoolId: n.schoolId, lastNudgedAt: n.lastNudgedAt })),
        tutoring: tutoringSeats.map((t) => ({
          tutorGroupId: t.tutorGroupId,
          tutorGroupName: t.tutorGroup.name,
          joinedAt: t.joinedAt,
        })),
        invitations: [
          ...schoolInvitations.map((i) => ({
            kind: 'school' as const,
            schoolId: i.schoolId,
            schoolName: i.school.name,
            role: i.role,
            email: i.email,
            firstName: i.firstName,
            lastName: i.lastName,
            phone: i.phone,
            status: i.status,
            expiresAt: i.expiresAt,
            acceptedAt: i.acceptedAt,
            lastSentAt: i.lastSentAt,
            createdAt: i.createdAt,
          })),
          ...tutoringInvitations.map((i) => ({
            kind: 'tutoring' as const,
            tutorGroupId: i.tutorGroupId,
            tutorGroupName: i.tutorGroup.name,
            email: i.email,
            status: i.status,
            expiresAt: i.expiresAt,
            acceptedAt: i.acceptedAt,
            lastSentAt: i.lastSentAt,
            createdAt: i.createdAt,
          })),
        ],
        assistantAccess: assistantSchools.map((s) => ({ schoolId: s.id, schoolName: s.name })),
        ownedSchools: ownedSchools.map((s) => ({
          schoolId: s.id,
          name: s.name,
          slug: s.slug,
          kind: s.kind,
          status: s.status,
          createdAt: s.createdAt,
          closedAt: s.deletedAt,
        })),
      },
      assets: [],
    };
  }
}
