/**
 * `lesson PRACTICED_BY exercise` — which text an exercise is about (plan 101, step 36), worked out
 * for the material made before authors could say it.
 *
 * Certain in one case only: the exercise stands in a module with a single text and no rule.
 * Otherwise it is listed for a person to decide. An exercise attached to a rule, or to a text
 * already, is left alone, so a second run adds nothing and an author's choice is never widened.
 */
import type { PrismaClient } from '../generated/prisma/client.js';

export interface TextLink {
  exerciseId: string;
  lessonId: string;
  ownerSchoolId: string | null;
}

export interface UndecidedModule {
  containerId: string;
  title: string;
  lessons: number;
  rules: number;
  exerciseIds: string[];
}

export interface TextLinkPlan {
  links: TextLink[];
  /** Modules the links come from. */
  modules: number;
  undecided: UndecidedModule[];
}

export interface VersionRows {
  containerId: string;
  title: string;
  items: Array<{ itemType: string; itemId: string }>;
}

/** The decision, apart from the database: `settled` are exercises that already belong somewhere. */
export function decideTextLinks(
  versions: readonly VersionRows[],
  settled: ReadonlySet<string>,
): {
  pairs: Array<{ exerciseId: string; lessonId: string }>;
  modules: number;
  undecided: UndecidedModule[];
} {
  const pairs = new Map<string, { exerciseId: string; lessonId: string }>();
  const modules = new Set<string>();
  const undecided = new Map<string, UndecidedModule>();

  for (const version of versions) {
    const of = (type: string): string[] => [
      ...new Set(version.items.filter((i) => i.itemType === type).map((i) => i.itemId)),
    ];
    const lessons = of('LESSON');
    const rules = of('GRAMMAR_RULE');
    const open = of('EXERCISE').filter((id) => !settled.has(id));
    if (lessons.length === 0 || open.length === 0) continue;

    if (lessons.length === 1 && rules.length === 0) {
      modules.add(version.containerId);
      for (const exerciseId of open) {
        pairs.set(`${exerciseId}|${lessons[0]}`, { exerciseId, lessonId: lessons[0] });
      }
      continue;
    }
    const known = undecided.get(version.containerId);
    undecided.set(version.containerId, {
      containerId: version.containerId,
      title: version.title,
      lessons: lessons.length,
      rules: rules.length,
      exerciseIds: [...new Set([...(known?.exerciseIds ?? []), ...open])],
    });
  }

  // A module may be plain in its published version and not in its draft: what is decided is decided.
  const decided = new Set([...pairs.values()].map((pair) => pair.exerciseId));
  const left = [...undecided.values()]
    .map((row) => ({ ...row, exerciseIds: row.exerciseIds.filter((id) => !decided.has(id)) }))
    .filter((row) => row.exerciseIds.length > 0);
  return { pairs: [...pairs.values()], modules: modules.size, undecided: left };
}

/** Reads the live versions (draft and published) of the containers, or of all of them. */
export async function planTextLinks(
  prisma: PrismaClient,
  containerIds?: readonly string[],
): Promise<TextLinkPlan> {
  const rows = await prisma.containerVersion.findMany({
    where: {
      status: { in: ['DRAFT', 'PUBLISHED'] },
      container: { deletedAt: null, ...(containerIds ? { id: { in: [...containerIds] } } : {}) },
      items: { some: { itemType: 'EXERCISE' } },
    },
    select: {
      containerId: true,
      container: { select: { title: true } },
      items: { select: { itemType: true, itemId: true }, orderBy: { position: 'asc' } },
    },
    orderBy: { containerId: 'asc' },
  });

  const exerciseIds = [
    ...new Set(
      rows.flatMap((r) => r.items.filter((i) => i.itemType === 'EXERCISE').map((i) => i.itemId)),
    ),
  ];
  const lessonIds = [
    ...new Set(
      rows.flatMap((r) => r.items.filter((i) => i.itemType === 'LESSON').map((i) => i.itemId)),
    ),
  ];
  const [pool, relations, exercises, lessons] = await Promise.all([
    prisma.grammarRuleExercisePool.findMany({
      where: { exerciseId: { in: exerciseIds } },
      select: { exerciseId: true },
    }),
    prisma.contentRelation.findMany({
      where: {
        targetType: 'EXERCISE',
        targetId: { in: exerciseIds },
        relationKind: 'PRACTICED_BY',
        sourceType: { in: ['GRAMMAR_RULE', 'LESSON'] },
      },
      select: { targetId: true },
    }),
    prisma.exercise.findMany({
      where: { id: { in: exerciseIds }, deletedAt: null },
      select: { id: true },
    }),
    prisma.lesson.findMany({
      where: { id: { in: lessonIds }, deletedAt: null },
      select: { id: true, ownerSchoolId: true },
    }),
  ]);
  const alive = new Set([...exercises.map((e) => e.id), ...lessons.map((l) => l.id)]);
  const schoolOf = new Map(lessons.map((lesson) => [lesson.id, lesson.ownerSchoolId]));

  const { pairs, modules, undecided } = decideTextLinks(
    rows.map((row) => ({
      containerId: row.containerId,
      title: row.container.title,
      items: row.items.filter((i) => i.itemType === 'GRAMMAR_RULE' || alive.has(i.itemId)),
    })),
    new Set([...pool.map((p) => p.exerciseId), ...relations.map((r) => r.targetId)]),
  );
  return {
    links: pairs.map((pair) => ({ ...pair, ownerSchoolId: schoolOf.get(pair.lessonId) ?? null })),
    modules,
    undecided,
  };
}

export async function writeTextLinks(
  prisma: PrismaClient,
  links: readonly TextLink[],
  createdByUserId: string,
): Promise<number> {
  if (links.length === 0) return 0;
  const { count } = await prisma.contentRelation.createMany({
    data: links.map((link) => ({
      sourceType: 'LESSON' as const,
      sourceId: link.lessonId,
      targetType: 'EXERCISE' as const,
      targetId: link.exerciseId,
      relationKind: 'PRACTICED_BY' as const,
      ownerSchoolId: link.ownerSchoolId,
      createdByUserId,
    })),
    skipDuplicates: true,
  });
  return count;
}

/** For the seeds: the same rule over the modules a seed has just written. */
export async function linkExercisesToTexts(
  prisma: PrismaClient,
  moduleIds: readonly string[],
  createdByUserId: string,
): Promise<void> {
  const plan = await planTextLinks(prisma, moduleIds);
  const written = await writeTextLinks(prisma, plan.links, createdByUserId);
  const left = plan.undecided.reduce((sum, row) => sum + row.exerciseIds.length, 0);
  console.log(`  ✓ Exercises to a text: ${written} linked, ${left} left for a person to decide`);
}
