/* eslint-disable @typescript-eslint/require-await -- in-memory fakes of async ports */
jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));
jest.mock(
  '@ssz/contracts',
  () => ({ CONTENT_EVENT_TYPES: { SCHOOL_STUDY_RETIRED: 'content.school.study_retired' } }),
  { virtual: true },
);

import { SchoolMaterialsPrismaStore } from './school-materials.prisma.store.js';

const SCHOOL = 'school-1';
const OWNER = { kind: 'school', schoolId: SCHOOL } as const;
const AUTHOR = { kind: 'user', userId: 'author-1' } as const;

type Rows = Record<string, unknown[]>;

/** Every model answers findMany with its rows; deletes record their `where`. */
function fakePrisma(rows: Rows) {
  const log: Array<[string, string, unknown]> = [];
  const model = (name: string) => ({
    findMany: jest.fn(async (args: unknown) => {
      log.push([name, 'findMany', args]);
      return rows[name] ?? [];
    }),
    deleteMany: jest.fn(async (args: unknown) => {
      log.push([name, 'deleteMany', args]);
      return { count: (rows[`${name}:deleted`] as unknown[] | undefined)?.length ?? 1 };
    }),
    updateMany: jest.fn(async (args: unknown) => {
      log.push([name, 'updateMany', args]);
      return { count: 1 };
    }),
  });
  const names = [
    'container',
    'lesson',
    'vocabularyList',
    'grammarRule',
    'exercise',
    'tag',
    'canDoDescriptor',
    'vocabularyItem',
    'grammarRuleAtom',
    'containerItem',
    'lessonListeningStage',
    'lessonVideoQuestion',
    'lessonVariantGlossaryMark',
    'lessonTextSpan',
    'lessonGrammarExample',
    'exerciseItemTarget',
    'grammarRuleExercisePool',
    'contentShare',
    'personalVocabularyEntry',
    'tagAssignment',
    'contentRelation',
    'contentEntitlement',
    'containerVersion',
    'contentAuditLog',
    'workspaceCoverageRecipe',
  ];
  const prisma: Record<string, unknown> = Object.fromEntries(names.map((n) => [n, model(n)]));
  prisma.$transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma);
  return { prisma, log };
}

function store(rows: Rows) {
  const { prisma, log } = fakePrisma(rows);
  const published: Array<[string, unknown]> = [];
  const events = {
    publish: jest.fn(async (type: string, e: unknown) => void published.push([type, e])),
  };
  return {
    store: new SchoolMaterialsPrismaStore(prisma as never, events as never),
    log,
    published,
  };
}

describe('SchoolMaterialsPrismaStore.loadGraph', () => {
  it("turns the school's rows into edges and anybody else's into holds", async () => {
    const { store: s } = store({
      container: [{ id: 'C1', containerType: 'COURSE' }],
      lesson: [{ id: 'L1' }],
      vocabularyList: [{ id: 'V1' }],
      exercise: [{ id: 'E1' }],
      vocabularyItem: [{ id: 'I1', vocabularyListId: 'V1' }],
      // Both reads of container items answer the same rows here; the second is the foreign one.
      containerItem: [
        { itemType: 'LESSON', itemId: 'L1', containerVersion: { containerId: 'C1' } },
      ],
      lessonListeningStage: [{ exerciseId: 'E1', variant: { lessonId: 'FOREIGN-LESSON' } }],
      contentShare: [{ entityType: 'LESSON', entityId: 'L1' }],
      personalVocabularyEntry: [{ vocabularyItemId: 'I1' }],
    });

    const graph = await s.loadGraph(OWNER, new Date('2026-11-10T00:00:00Z'));

    expect(graph.materials).toEqual(
      expect.arrayContaining([
        { kind: 'container', id: 'C1', containerType: 'course' },
        { kind: 'lesson', id: 'L1' },
        { kind: 'vocabulary_list', id: 'V1' },
        { kind: 'exercise', id: 'E1' },
      ]),
    );
    expect(graph.edges).toContainEqual({
      from: { kind: 'container', id: 'C1' },
      to: { kind: 'lesson', id: 'L1' },
    });
    expect(graph.holds).toEqual(
      expect.arrayContaining([
        { to: { kind: 'lesson', id: 'L1' }, reason: 'foreign_reference' },
        { to: { kind: 'exercise', id: 'E1' }, reason: 'foreign_reference' },
        { to: { kind: 'lesson', id: 'L1' }, reason: 'share' },
        { to: { kind: 'vocabulary_list', id: 'V1' }, reason: 'personal_word' },
      ]),
    );
  });

  it('reads foreign container items only from live containers of other owners', async () => {
    const { store: s, log } = store({ lesson: [{ id: 'L1' }] });
    await s.loadGraph(OWNER, new Date());
    const foreignRead = log.find(
      ([m, op, args]) =>
        m === 'containerItem' && op === 'findMany' && JSON.stringify(args).includes('itemId'),
    );
    expect(foreignRead?.[2]).toMatchObject({
      where: {
        itemId: { in: ['L1'] },
        containerVersion: {
          container: {
            deletedAt: null,
            OR: [{ ownerSchoolId: null }, { ownerSchoolId: { not: SCHOOL } }],
          },
        },
      },
    });
  });

  it('counts only live, unexpired shares', async () => {
    const now = new Date('2026-11-10T00:00:00Z');
    const { store: s, log } = store({ lesson: [{ id: 'L1' }] });
    await s.loadGraph(OWNER, now);
    const shares = log.find(([m]) => m === 'contentShare');
    expect(shares?.[2]).toMatchObject({
      where: { revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    });
  });
});

describe('SchoolMaterialsPrismaStore.deleteMaterials', () => {
  it("announces each container, then deletes only the school's rows with what describes them", async () => {
    const {
      store: s,
      log,
      published,
    } = store({ container: [{ id: 'C1', ownerUserId: 'author' }] });

    await s.deleteMaterials(OWNER, [{ kind: 'container', id: 'C1', containerType: 'course' }]);

    expect(published).toHaveLength(1);
    expect(published[0][0]).toBe('content.container.deleted');
    expect((published[0][1] as { payload: unknown }).payload).toEqual({
      containerId: 'C1',
      ownerUserId: 'author',
    });
    const deletes = log.filter(([, op]) => op === 'deleteMany').map(([m]) => m);
    expect(deletes).toEqual([
      'tagAssignment',
      'contentShare',
      'contentRelation',
      'contentAuditLog',
      'contentEntitlement',
      'containerVersion',
      'container',
    ]);
    const containerDelete = log.find(([m, op]) => m === 'container' && op === 'deleteMany');
    expect(containerDelete?.[2]).toEqual({ where: { id: { in: ['C1'] }, ownerSchoolId: SCHOOL } });
  });

  it("a purged school's container is announced with the reason and the school (Q11)", async () => {
    const { store: s, published } = store({ container: [{ id: 'C1', ownerUserId: 'author' }] });

    await s.deleteMaterials(OWNER, [{ kind: 'container', id: 'C1', containerType: 'course' }], {
      schoolPurged: true,
    });

    expect((published[0][1] as { payload: unknown }).payload).toEqual({
      containerId: 'C1',
      ownerUserId: 'author',
      reason: 'school_purged',
      schoolId: SCHOOL,
    });
  });

  it('an author never gets a school reason, even if asked', async () => {
    const { store: s, published } = store({ container: [{ id: 'C1', ownerUserId: 'author-1' }] });
    await s.deleteMaterials(AUTHOR, [{ kind: 'container', id: 'C1', containerType: 'course' }], {
      schoolPurged: true,
    });
    expect((published[0][1] as { payload: unknown }).payload).toEqual({
      containerId: 'C1',
      ownerUserId: 'author-1',
    });
  });

  it("touches nothing for a container that is not the school's (already gone, or another owner)", async () => {
    const { store: s, log, published } = store({ container: [] });
    await s.deleteMaterials(OWNER, [{ kind: 'container', id: 'C-other', containerType: 'course' }]);
    expect(published).toEqual([]);
    expect(log.filter(([, op]) => op === 'deleteMany')).toEqual([]);
  });

  it('guards every material delete with the school as owner', async () => {
    const { store: s, log } = store({});
    await s.deleteMaterials(OWNER, [
      { kind: 'lesson', id: 'L1' },
      { kind: 'exercise', id: 'E1' },
      { kind: 'vocabulary_list', id: 'V1' },
      { kind: 'grammar_rule', id: 'R1' },
      { kind: 'tag', id: 'T1' },
      { kind: 'can_do', id: 'D1' },
    ]);
    for (const model of [
      'lesson',
      'exercise',
      'vocabularyList',
      'grammarRule',
      'tag',
      'canDoDescriptor',
    ]) {
      const call = log.find(([m, op]) => m === model && op === 'deleteMany');
      expect(call?.[2]).toMatchObject({ where: { ownerSchoolId: SCHOOL } });
    }
  });
});

describe('SchoolMaterialsPrismaStore and the grammar catalogue (plan 101, step 13)', () => {
  const RULE_ATOM = 'a1000000-0000-5000-8000-000000000001';
  const target = (exerciseId: string, atomId: string) => ({
    exerciseId,
    atomType: 'GRAMMAR_RULE_ATOM',
    atomId,
  });
  const rows = (...exerciseItemTarget: unknown[]) => ({
    exercise: [{ id: 'E1' }],
    grammarRule: [{ id: 'R1' }],
    grammarRuleAtom: [{ id: RULE_ATOM, grammarRuleId: 'R1', catalogAtomId: 'nb:passive.s-form' }],
    exerciseItemTarget,
  });

  it('holds nothing of the school through a catalogue key, own exercise or foreign', async () => {
    const { store: s } = store(
      rows(target('E1', 'nb:passive.s-form'), target('FOREIGN', 'nb:passive.s-form')),
    );
    const graph = await s.loadGraph(OWNER, new Date());
    expect(graph.edges).toEqual([]);
    expect(graph.holds).toEqual([]);
  });

  it('still holds a rule whose linked atom a foreign exercise names by uuid', async () => {
    const { store: s } = store(rows(target('FOREIGN', RULE_ATOM)));
    const graph = await s.loadGraph(OWNER, new Date());
    expect(graph.holds).toEqual([
      { to: { kind: 'grammar_rule', id: 'R1' }, reason: 'foreign_reference' },
    ]);
  });

  it("holds a rule through the grammar a text shows, the school's own text or a foreign one", async () => {
    const { store: s } = store({
      lesson: [{ id: 'L1' }],
      grammarRule: [{ id: 'R1' }],
      grammarRuleAtom: [{ id: RULE_ATOM, grammarRuleId: 'R1', catalogAtomId: null }],
      lessonGrammarExample: [
        { lessonId: 'L1', atomId: RULE_ATOM },
        { lessonId: 'FOREIGN', atomId: RULE_ATOM },
        { lessonId: 'FOREIGN', atomId: 'nb:passive.s-form' },
      ],
    });
    const graph = await s.loadGraph(OWNER, new Date());
    expect(graph.edges).toEqual([
      { from: { kind: 'lesson', id: 'L1' }, to: { kind: 'grammar_rule', id: 'R1' } },
    ]);
    expect(graph.holds).toEqual([
      { to: { kind: 'grammar_rule', id: 'R1' }, reason: 'foreign_reference' },
    ]);
  });

  it('deletes the rule and never the catalogue', async () => {
    // The fake has no catalogue models: a call to one would throw.
    const { store: s, log } = store({});
    await s.deleteMaterials(OWNER, [{ kind: 'grammar_rule', id: 'R1' }]);
    expect(log.map(([m, op]) => `${m}.${op}`)).toContain('grammarRule.deleteMany');
  });
});

describe('SchoolMaterialsPrismaStore — an author as owner (step 4c)', () => {
  it("reads the author's own rows (no school) and no tags or can-do", async () => {
    const { store: s, log } = store({ lesson: [{ id: 'L1' }] });
    await s.loadGraph(AUTHOR, new Date());
    const read = (model: string) =>
      log.find(([m, op]) => m === model && op === 'findMany')?.[2] as { where: unknown };
    expect(read('container').where).toEqual({ ownerSchoolId: null, ownerUserId: 'author-1' });
    expect(read('lesson').where).toEqual({ ownerSchoolId: null, ownerUserId: 'author-1' });
    expect(read('tag').where).toEqual({ id: { in: [] } });
    const foreignRead = log.find(
      ([m, op, args]) =>
        m === 'containerItem' && op === 'findMany' && JSON.stringify(args).includes('itemId'),
    );
    expect(foreignRead?.[2]).toMatchObject({
      where: {
        containerVersion: {
          container: { deletedAt: null, NOT: [{ ownerSchoolId: null, ownerUserId: 'author-1' }] },
        },
      },
    });
  });

  it('guards every delete with the author and leaves tags and can-do alone', async () => {
    const { store: s, log } = store({ container: [{ id: 'C1', ownerUserId: 'author-1' }] });
    await s.deleteMaterials(AUTHOR, [
      { kind: 'container', id: 'C1', containerType: 'course' },
      { kind: 'lesson', id: 'L1' },
      { kind: 'tag', id: 'T1' },
    ]);
    for (const model of ['container', 'lesson']) {
      const call = log.find(([m, op]) => m === model && op === 'deleteMany');
      expect(call?.[2]).toMatchObject({ where: { ownerSchoolId: null, ownerUserId: 'author-1' } });
    }
    expect(log.find(([m, op]) => m === 'tag' && op === 'deleteMany')).toBeUndefined();
  });
});

describe('SchoolMaterialsPrismaStore.announceStudyRetired (Q11)', () => {
  it("sends the exercises and the lists' words in chunks of a thousand ids", async () => {
    const words = Array.from({ length: 600 }, (_, i) => ({ id: `w${i}` }));
    const exercises = Array.from({ length: 900 }, (_, i) => `e${i}`);
    const { store: s, log, published } = store({ vocabularyItem: words });

    await s.announceStudyRetired(SCHOOL, exercises, ['V1']);

    expect(log).toContainEqual([
      'vocabularyItem',
      'findMany',
      { where: { vocabularyListId: { in: ['V1'] } }, select: { id: true } },
    ]);
    expect(published.map(([type]) => type)).toEqual([
      'content.school.study_retired',
      'content.school.study_retired',
    ]);
    const [first, second] = published.map(([, p]) => p) as Array<{
      schoolId: string;
      exerciseIds: string[];
      vocabularyItemIds: string[];
    }>;
    expect(first.schoolId).toBe(SCHOOL);
    expect(first.exerciseIds).toHaveLength(900);
    expect(first.vocabularyItemIds).toHaveLength(100);
    expect(second.exerciseIds).toEqual([]);
    expect(second.vocabularyItemIds).toHaveLength(500);
  });

  it('sends nothing when there is nothing to retire, and reads no words without lists', async () => {
    const { store: s, log, published } = store({});
    await s.announceStudyRetired(SCHOOL, [], []);
    expect(published).toEqual([]);
    expect(log).toEqual([]);
  });
});

describe('SchoolMaterialsPrismaStore.findObsoleteCourses', () => {
  it('reads obsolete courses of any owner set before the cut-off', async () => {
    const cutoff = new Date('2026-11-09T00:00:00Z');
    const { store: s, log } = store({
      container: [
        { id: 'C1', ownerSchoolId: SCHOOL, ownerUserId: 'teacher' },
        { id: 'C2', ownerSchoolId: null, ownerUserId: 'author-1' },
      ],
    });

    const courses = await s.findObsoleteCourses(cutoff);

    expect(courses).toEqual([
      { id: 'C1', owner: OWNER },
      { id: 'C2', owner: AUTHOR },
    ]);
    expect(log[0][2]).toMatchObject({
      where: {
        containerType: 'COURSE',
        maintenanceStatus: 'OBSOLETE',
        OR: [{ maintenanceChangedAt: null }, { maintenanceChangedAt: { lt: cutoff } }],
      },
    });
  });
});
