import { jest } from '@jest/globals';
import { ExportUserDataHandler } from './application/queries/export-user-data.handler.js';
import { ExportUserDataQuery } from './application/queries/export-user-data.query.js';
import { UserDataExportPrismaReader } from './infrastructure/persistence/user-data-export.prisma.reader.js';

// Plan 96, step 14.

const at = new Date('2026-11-01T10:00:00Z');

function setup(rows: Partial<Record<string, unknown[]>> = {}) {
  const table = (name: string) => ({ findMany: jest.fn(async (_args: unknown) => rows[name] ?? []) });
  const prisma = {
    schoolMember: table('schoolMember'),
    schoolGroupMember: table('schoolGroupMember'),
    schoolMembership: table('schoolMembership'),
    studentLevelHistory: table('studentLevelHistory'),
    studentNudge: table('studentNudge'),
    tutoringStudent: table('tutoringStudent'),
    schoolInvitation: table('schoolInvitation'),
    tutoringInvitation: table('tutoringInvitation'),
    school: { findMany: jest.fn(async (_args: unknown) => [] as unknown[]) },
  };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('answers empty sections for a user never seen and reads no invitations without an address', async () => {
    const { prisma, reader } = setup();

    expect(await reader.read('u1', null)).toEqual({
      sections: {
        schoolRoles: [],
        groupSeats: [],
        applications: [],
        levelHistory: [],
        nudges: [],
        tutoring: [],
        invitations: [],
        assistantAccess: [],
        ownedSchools: [],
      },
      assets: [],
    });
    expect(prisma.schoolInvitation.findMany).not.toHaveBeenCalled();
    expect(prisma.tutoringInvitation.findMany).not.toHaveBeenCalled();
    expect(prisma.schoolMember.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1' } }));
    expect(prisma.schoolMembership.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { studentId: 'u1' } }),
    );
    expect(prisma.school.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { assistantStudentIds: { has: 'u1' } } }),
    );
    expect(prisma.school.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ownerId: 'u1' } }));
  });

  it('reads invitations by the address, case-insensitively, without their tokens or who invited', async () => {
    const { prisma, reader } = setup({
      schoolInvitation: [
        {
          id: 'inv-1',
          schoolId: 's1',
          school: { name: 'Nordick' },
          email: 'Ola@Example.com',
          role: 'STUDENT',
          kind: 'register',
          invitedBy: 'owner-1',
          token: 'secret-token',
          status: 'ACCEPTED',
          expiresAt: at,
          acceptedAt: at,
          lastSentAt: at,
          firstName: 'Ola',
          lastName: null,
          phone: null,
          createdAt: at,
        },
      ],
      tutoringInvitation: [
        {
          id: 'inv-2',
          tutorGroupId: 't1',
          tutorGroup: { name: 'Kari' },
          email: 'ola@example.com',
          token: 'other-token',
          status: 'PENDING',
          expiresAt: at,
          acceptedAt: null,
          lastSentAt: at,
          createdAt: at,
        },
      ],
    });

    const { sections } = await reader.read('u1', 'ola@example.com');

    expect(prisma.schoolInvitation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: { equals: 'ola@example.com', mode: 'insensitive' } } }),
    );
    expect(sections.invitations).toEqual([
      expect.objectContaining({ kind: 'school', schoolName: 'Nordick', role: 'STUDENT', firstName: 'Ola' }),
      expect.objectContaining({ kind: 'tutoring', tutorGroupName: 'Kari', status: 'PENDING' }),
    ]);
    expect(JSON.stringify(sections)).not.toMatch(/secret-token|other-token|owner-1|inv-1|inv-2/);
  });

  it('names the school of each roster row, keeps every role, and drops who assessed the level', async () => {
    const { reader } = setup({
      schoolMember: [
        { id: 'm1', schoolId: 's1', school: { name: 'Nordick' }, userId: 'u1', role: 'TEACHER', status: 'active', level: null, joinedAt: at, name: 'Ola', avatarUrl: 'x' },
      ],
      studentLevelHistory: [
        { id: 'l1', schoolId: 's1', studentId: 'u1', level: 'A2', startedAt: at, endedAt: null, groupId: 'g1', assessedBy: 'teacher-1', createdAt: at },
      ],
    });

    const { sections } = await reader.read('u1', null);

    expect(sections.schoolRoles).toEqual([
      { schoolId: 's1', schoolName: 'Nordick', role: 'TEACHER', status: 'active', level: null, joinedAt: at },
    ]);
    expect(sections.levelHistory).toEqual([{ schoolId: 's1', groupId: 'g1', level: 'A2', startedAt: at, endedAt: null }]);
  });
});

describe('ExportUserDataHandler', () => {
  it('passes the address on and wraps the rows into organization’s section', async () => {
    const reader = { read: jest.fn(async (_userId: string, _email: string | null) => ({ sections: { nudges: [] }, assets: [] })) };

    const section = await new ExportUserDataHandler(reader).execute(new ExportUserDataQuery('u1', 'a@b.c'));

    expect(reader.read).toHaveBeenCalledWith('u1', 'a@b.c');
    expect(section).toMatchObject({ service: 'organization', userId: 'u1', sections: { nudges: [] }, assets: [] });
  });
});
