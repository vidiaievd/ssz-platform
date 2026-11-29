// The generated Prisma client does not load under jest; the handler only needs the token.
jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { GetPreflightHandler } from './get-preflight.handler.js';
import { GetPreflightQuery } from './get-preflight.query.js';

// A course keeps its material in modules (OQ-6). The version report checks two things of
// that shape: material on the course itself blocks publication, and the course-wide
// counts (grammar rules, exercises) take what the modules hold.

const COURSE_VERSION = 'course-v1';
const MODULE_ID = 'module-1';
const MODULE_DRAFT = 'module-1-draft';

type Item = { id: string; itemType: string; itemId: string; sectionId: string | null };

function makeHandler(courseItems: Item[], moduleCounts: Array<{ itemType: string; n: number }>) {
  const model = () => ({
    findMany: jest.fn().mockResolvedValue([]),
    groupBy: jest.fn().mockResolvedValue([]),
  });
  const prisma: Record<string, ReturnType<typeof model> & Record<string, jest.Mock>> = {
    containerVersion: {
      ...model(),
      findUnique: jest.fn().mockResolvedValue({
        id: COURSE_VERSION,
        containerId: 'course-1',
        container: { containerType: 'COURSE', levelSystem: 'SINGLE', ownerSchoolId: null },
      }),
      findMany: jest.fn().mockResolvedValue([{ id: MODULE_DRAFT, containerId: MODULE_ID }]),
    },
    containerItem: {
      ...model(),
      findMany: jest.fn().mockResolvedValue(courseItems),
      groupBy: jest.fn().mockResolvedValue(
        moduleCounts.map((c) => ({
          containerVersionId: MODULE_DRAFT,
          itemType: c.itemType,
          _count: { id: c.n },
        })),
      ),
    },
    container: {
      ...model(),
      findMany: jest.fn().mockResolvedValue([{ id: MODULE_ID, currentPublishedVersionId: null }]),
    },
  };
  const prismaProxy = new Proxy(prisma, {
    get: (target, name: string) => (target[name] ??= model()),
  });
  return new GetPreflightHandler(
    prismaProxy as never,
    { getCourseTeachers: jest.fn().mockResolvedValue([]) } as never,
    { guideFor: jest.fn() } as never,
  );
}

const moduleItem: Item = { id: 'ci-1', itemType: 'CONTAINER', itemId: MODULE_ID, sectionId: null };

describe('GetPreflightHandler — a course built from modules', () => {
  it('blocks material placed on the course outside a module', async () => {
    const handler = makeHandler(
      [moduleItem, { id: 'ci-2', itemType: 'LESSON', itemId: 'lesson-1', sectionId: null }],
      [{ itemType: 'EXERCISE', n: 4 }],
    );
    const result = await handler.execute(new GetPreflightQuery(COURSE_VERSION));

    expect(result.blockers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ruleCode: 'ITEM_OUTSIDE_MODULE',
          itemType: 'LESSON',
          itemId: 'lesson-1',
        }),
      ]),
    );
  });

  it('counts grammar rules and exercises inside the modules', async () => {
    const handler = makeHandler(
      [moduleItem],
      [
        { itemType: 'GRAMMAR_RULE', n: 1 },
        { itemType: 'EXERCISE', n: 4 },
        { itemType: 'LESSON', n: 1 },
      ],
    );
    const result = await handler.execute(new GetPreflightQuery(COURSE_VERSION));

    expect(result.blockers).toEqual([]);
    const warnings = result.warnings.map((w) => w.ruleCode);
    expect(warnings).not.toContain('NO_GRAMMAR');
    expect(warnings).not.toContain('EXERCISE_COUNT_LOW');
  });

  it('still warns when the modules hold too few exercises and no rule', async () => {
    const handler = makeHandler([moduleItem], [{ itemType: 'EXERCISE', n: 2 }]);
    const result = await handler.execute(new GetPreflightQuery(COURSE_VERSION));

    const warnings = result.warnings.map((w) => w.ruleCode);
    expect(warnings).toContain('NO_GRAMMAR');
    expect(warnings).toContain('EXERCISE_COUNT_LOW');
    expect(result.warnings.find((w) => w.ruleCode === 'EXERCISE_COUNT_LOW')?.detail).toMatch(
      /has 2 exercises/,
    );
  });
});

// Plan 91, step 1a.3d: a free-form exercise without an answer for the learner to compare with
// is flagged where a learner without a school can arrive — a public container, or a module of
// a public course — and nowhere else.
describe('GetPreflightHandler — free-form work a learner without a school takes', () => {
  const MODULE_VERSION = 'module-v1';
  const EXERCISE_ID = 'ex-1';

  function makeModuleHandler(opts: { visibility: string; heldByPublicCourse: boolean }) {
    const model = () => ({
      findMany: jest.fn().mockResolvedValue([]),
      groupBy: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    });
    const findFirst = jest.fn().mockResolvedValue(opts.heldByPublicCourse ? { id: 'ci-c' } : null);
    const prisma: Record<string, ReturnType<typeof model> & Record<string, jest.Mock>> = {
      containerVersion: {
        ...model(),
        findUnique: jest.fn().mockResolvedValue({
          id: MODULE_VERSION,
          containerId: 'module-1',
          container: {
            containerType: 'MODULE',
            levelSystem: 'SINGLE',
            ownerSchoolId: null,
            visibility: opts.visibility,
          },
        }),
      },
      containerItem: {
        ...model(),
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'ci-1', itemType: 'EXERCISE', itemId: EXERCISE_ID, sectionId: null },
          ]),
        findFirst,
      },
      exerciseInstruction: {
        ...model(),
        findMany: jest.fn().mockResolvedValue([{ exerciseId: EXERCISE_ID }]),
      },
      exercise: {
        ...model(),
        // The audio layer asks with an OR on the audio flag; the editorial query does not.
        findMany: jest.fn().mockImplementation((args: { where: { OR?: unknown } }) =>
          Promise.resolve(
            args.where.OR
              ? []
              : [
                  {
                    id: EXERCISE_ID,
                    content: {},
                    expectedAnswers: { model: '' },
                    draftContent: null,
                    draftExpectedAnswers: null,
                    draftUpdatedAt: null,
                    targetLanguage: 'nb',
                    template: { code: 'writing_task' },
                  },
                ],
          ),
        ),
      },
    };
    const prismaProxy = new Proxy(prisma, {
      get: (target, name: string) => (target[name] ??= model()),
    });
    const handler = new GetPreflightHandler(
      prismaProxy as never,
      { getCourseTeachers: jest.fn().mockResolvedValue([]) } as never,
      { guideFor: jest.fn() } as never,
    );
    return { handler, findFirst };
  }

  const warningCodes = async (handler: GetPreflightHandler) =>
    (await handler.execute(new GetPreflightQuery(MODULE_VERSION))).warnings.map((w) => w.ruleCode);

  it('flags a writing task with no example answer in a public module, once', async () => {
    const { handler, findFirst } = makeModuleHandler({ visibility: 'PUBLIC', heldByPublicCourse: false });
    const codes = await warningCodes(handler);

    expect(codes).toContain('SELF_STUDY_NO_KEY');
    // The template's own warning says the same thing and is dropped.
    expect(codes).not.toContain('WRITINGTASK_EX_NO_MODEL');
    // Public on its own: no need to look for a holding course.
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('flags it in a private module of a public course', async () => {
    const { handler } = makeModuleHandler({ visibility: 'PRIVATE', heldByPublicCourse: true });
    expect(await warningCodes(handler)).toContain('SELF_STUDY_NO_KEY');
  });

  it('keeps to the template warning where no learner without a school arrives', async () => {
    const { handler } = makeModuleHandler({ visibility: 'SCHOOL_PRIVATE', heldByPublicCourse: false });
    const codes = await warningCodes(handler);

    expect(codes).not.toContain('SELF_STUDY_NO_KEY');
    expect(codes).toContain('WRITINGTASK_EX_NO_MODEL');
  });
});
