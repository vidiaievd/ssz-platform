import { jest } from '@jest/globals';
import { UserDataExportPrismaReader } from '../../../../src/modules/user-data-export/infrastructure/persistence/user-data-export.prisma.reader.js';

const at = new Date('2026-11-01T10:00:00Z');

function setup(rows: Partial<Record<string, unknown[]>> = {}) {
  const table = (name: string) => ({ findMany: jest.fn<(args: unknown) => Promise<unknown[]>>().mockResolvedValue(rows[name] ?? []) });
  const prisma = {
    enrollment: table('enrollment'),
    assignment: table('assignment'),
    userProgress: table('userProgress'),
    srsReviewCard: table('srsReviewCard'),
    canDoProgress: table('canDoProgress'),
    atomFlag: table('atomFlag'),
  };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('reads every table the eraser deletes, by the user', async () => {
    const { prisma, reader } = setup();

    const content = await reader.read('u1');

    for (const t of ['enrollment', 'userProgress', 'srsReviewCard', 'canDoProgress', 'atomFlag'] as const) {
      expect(prisma[t].findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1' } }));
    }
    // One row per student, also for a group assignment.
    expect(prisma.assignment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { assigneeId: 'u1' } }));
    expect(content).toEqual({
      sections: { enrollments: [], assignments: [], progress: [], srsCards: [], canDo: [], grammarRuleFlags: [] },
      assets: [],
    });
  });

  it('keeps the ids attempts join on and leaves out the assigner and card ids', async () => {
    const { reader } = setup({
      enrollment: [{ id: 'e1', userId: 'u1', containerId: 'c1', schoolId: null, status: 'ACTIVE', enrolledAt: at }],
      assignment: [{ id: 'a1', assignerId: 'teacher-1', assigneeId: 'u1', contentType: 'EXERCISE', contentId: 'x1', status: 'ACTIVE', assignedAt: at, dueAt: at }],
      srsReviewCard: [{ id: 'card-1', userId: 'u1', contentType: 'VOCABULARY_ITEM', contentId: 'w1', state: 'REVIEW', dueAt: at, reps: 4 }],
    });

    const { sections } = await reader.read('u1');

    expect(sections.enrollments).toEqual([expect.objectContaining({ id: 'e1', containerId: 'c1' })]);
    expect(sections.assignments).toEqual([expect.objectContaining({ id: 'a1', contentId: 'x1' })]);
    expect(sections.srsCards).toEqual([expect.objectContaining({ contentId: 'w1', reps: 4 })]);
    const text = JSON.stringify(sections);
    expect(text).not.toContain('teacher-1');
    expect(text).not.toContain('card-1');
  });
});
