import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { WeakRulesReader } = await import('../../../../src/modules/weak-rules/weak-rules.reader.js');

function readerFor(courseTitles: Record<string, string> = {}) {
  const asked: { where?: unknown; locale?: string } = {};
  const prisma = {
    weakRuleDaily: {
      findMany: async ({ where }: { where: unknown }) => {
        asked.where = where;
        return [
          {
            userId: 'anna',
            atomId: 'nb:passive.s-form',
            exerciseId: 'e1',
            source: 'teacher',
            flaggedAt: new Date('2026-12-20T10:00:00Z'),
          },
        ];
      },
    },
  };
  const content = {
    describeAtoms: async (_refs: unknown, locale?: string) => {
      asked.locale = locale;
      return new Map([
        ['grammar_rule_atom:nb:passive.s-form', { title: 'S-пассив', parentId: null }],
      ]);
    },
    getCourseAtomTitles: async (courseId: string | null) =>
      new Map(courseId === null ? [] : Object.entries(courseTitles)),
  };
  return { reader: new WeakRulesReader(prisma as never, content as never), asked };
}

describe('the weak rules a viewer is shown (plan 101, steps 24–25)', () => {
  it('asks only for each learner’s work in the courses the viewer may see', async () => {
    const { reader, asked } = readerFor();
    await reader.read({
      learners: [
        { userId: 'anna', courseIds: ['c1'] },
        { userId: 'ben', courseIds: null },
      ],
      courseId: 'c1',
      window: 'course',
    });
    expect(asked.where).toEqual({
      OR: [{ userId: 'anna', containerId: { in: ['c1'] } }, { userId: 'ben' }],
      atomType: 'grammar_rule_atom',
      AND: [{ containerId: 'c1' }],
    });
  });

  it('names a catalogue atom in the reader’s language, the course’s wording beside it', async () => {
    const { reader, asked } = readerFor({ 'nb:passive.s-form': 's-passiv om rutiner' });
    const result = await reader.read({
      learners: [{ userId: 'anna', courseIds: null }],
      courseId: 'c1',
      window: 'course',
      locale: 'ru',
    });
    expect(asked.locale).toBe('ru');
    expect(result.rules[0]).toMatchObject({
      title: 'S-пассив',
      courseTitle: 's-passiv om rutiner',
    });
  });
});
