import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { UserDataExportPrismaReader } = await import(
  '../../../../src/modules/user-data-export/infrastructure/persistence/user-data-export.prisma.reader.js'
);

const at = new Date('2026-11-01T10:00:00Z');

const TABLES = [
  'userDirectory',
  'schoolMembership',
  'groupMembership',
  'enrollmentProjection',
  'progressActivity',
  'attemptEvidence',
  'atomEvidence',
  'skillMastery',
  'srsLimitRefusal',
  'itemProgress',
  'schoolActivity',
  'reviewTermAcceptance',
  'weakRuleDaily',
] as const;

function setup(rows: Partial<Record<(typeof TABLES)[number], unknown[]>> = {}) {
  const prisma = Object.fromEntries(
    TABLES.map((t) => [t, { findMany: jest.fn<(args: unknown) => Promise<unknown[]>>().mockResolvedValue(rows[t] ?? []) }]),
  ) as Record<(typeof TABLES)[number], { findMany: jest.Mock<(args: unknown) => Promise<unknown[]>> }>;
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('reads every per-learner table the eraser deletes', async () => {
    const { prisma, reader } = setup();

    const content = await reader.read('u1');

    for (const t of TABLES) {
      const where = t === 'schoolActivity' ? { actorId: 'u1' } : { userId: 'u1' };
      expect(prisma[t].findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    }
    expect(Object.keys(content.sections)).toHaveLength(TABLES.length);
    for (const list of Object.values(content.sections)) expect(list).toEqual([]);
    expect(content.assets).toEqual([]);
  });

  it('keeps the derived facts and drops ids, event ids, teachers and models', async () => {
    const { reader } = setup({
      attemptEvidence: [
        { id: 'row-1', eventId: 'ev-1', userId: 'u1', exerciseId: 'ex-1', score: 80, reviewedBy: 'teacher-1', occurredAt: at },
      ],
      reviewTermAcceptance: [
        { attemptId: 'att-1', userId: 'u1', modelId: 'm-1', promptVersion: 'v2', revisedBy: 'teacher-2', aiOutcome: 'accepted' },
      ],
    });

    const { sections } = await reader.read('u1');

    expect(sections.attemptEvidence).toEqual([{ userId: 'u1', exerciseId: 'ex-1', score: 80, occurredAt: at }]);
    expect(sections.reviewTermAcceptances).toEqual([{ attemptId: 'att-1', userId: 'u1', aiOutcome: 'accepted' }]);
  });
});
