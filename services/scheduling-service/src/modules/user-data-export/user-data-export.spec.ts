// Importing PrismaService by value loads the generated client (ESM) and breaks jest.
jest.mock('../../infrastructure/database/prisma.service.js', () => ({ PrismaService: class {} }));
// The built contracts package is not resolvable under this service's jest.
jest.mock(
  '@ssz/contracts',
  () => ({
    settleMessage: (ch: { ack(m: unknown): void; nack(m: unknown, a?: boolean, r?: boolean): void }, m: unknown, how: string) =>
      how === 'ack' ? ch.ack(m) : ch.nack(m, false, how === 'requeue'),
    userDataExportSection: (service: string, userId: string, content: object) => ({
      service,
      formatVersion: 1,
      userId,
      generatedAt: 'now',
      ...content,
    }),
  }),
  { virtual: true },
);

import { ExportUserDataHandler } from './application/queries/export-user-data.handler.js';
import { ExportUserDataQuery } from './application/queries/export-user-data.query.js';
import { UserDataExportPrismaReader } from './infrastructure/persistence/user-data-export.prisma.reader.js';

// Plan 96, step 14.

const at = new Date('2026-11-01T10:00:00Z');

function setup(rows: Partial<Record<string, unknown[]>> = {}) {
  const table = (name: string) => ({ findMany: jest.fn().mockResolvedValue(rows[name] ?? []) });
  const prisma = { lessonScore: table('lessonScore'), schoolMembership: table('schoolMembership') };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('reads what the eraser deletes, by the user', async () => {
    const { prisma, reader } = setup();

    expect(await reader.read('u1')).toEqual({ sections: { examScores: [], schoolRoles: [] }, assets: [] });
    expect(prisma.lessonScore.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { studentId: 'u1' } }));
    expect(prisma.schoolMembership.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1' } }));
  });

  it("gives each score its exam's day and group, never the teacher", async () => {
    const { prisma, reader } = setup({
      lessonScore: [
        {
          id: 'sc1',
          lessonId: 'l1',
          studentId: 'u1',
          score: 72,
          createdAt: at,
          updatedAt: at,
          lesson: {
            schoolId: 's1',
            groupId: 'g1',
            date: new Date('2026-10-20T00:00:00Z'),
            startTime: '18:00',
            type: 'exam',
            status: 'held',
            contentLessonId: null,
            passMark: 60,
          },
        },
      ],
      schoolMembership: [{ id: 'm1', schoolId: 's1', userId: 'u1', role: 'STUDENT' }],
    });

    const { sections } = await reader.read('u1');

    expect(sections).toEqual({
      examScores: [
        {
          schoolId: 's1',
          groupId: 'g1',
          date: '2026-10-20',
          startTime: '18:00',
          type: 'exam',
          lessonStatus: 'held',
          contentLessonId: null,
          passMark: 60,
          score: 72,
          createdAt: at,
          updatedAt: at,
        },
      ],
      schoolRoles: [{ schoolId: 's1', role: 'STUDENT' }],
    });
    const lessonSelect = prisma.lessonScore.findMany.mock.calls[0][0].include.lesson.select;
    expect(lessonSelect.teacherId).toBeUndefined();
  });
});

describe('ExportUserDataHandler', () => {
  it("wraps the reader's rows into scheduling's section", async () => {
    const reader = { read: jest.fn().mockResolvedValue({ sections: { examScores: [] }, assets: [] }) };

    const section = await new ExportUserDataHandler(reader).execute(new ExportUserDataQuery('u1'));

    expect(reader.read).toHaveBeenCalledWith('u1');
    expect(section).toEqual({
      service: 'scheduling',
      formatVersion: 1,
      userId: 'u1',
      generatedAt: 'now',
      sections: { examScores: [] },
      assets: [],
    });
  });
});
