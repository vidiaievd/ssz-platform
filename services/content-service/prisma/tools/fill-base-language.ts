/**
 * Fills `containers.base_language` and `exercises.source_language` on rows written before plan 100
 * (steps 1–2; rules — session A0 and the owner's answers of 20.12.2026). Run between the migration
 * that adds the columns and the one that makes them NOT NULL (docs/infra/RELEASE.md).
 *
 *   npx tsx prisma/tools/fill-base-language.ts            # dry run: the report, nothing written
 *   npx tsx prisma/tools/fill-base-language.ts --apply    # writes, in one transaction
 *
 * Env: DATABASE_URL; ORGANIZATION_SERVICE_URL + INTERNAL_SERVICE_TOKEN for the schools' languages
 * (unreachable → the step is skipped, the report says so). Only empty columns are written, so a
 * second run reports nothing to do.
 *
 * Three passes, in this order:
 * 1. Labels (A0-3): an instruction labelled `en` whose text is not English gets its real label —
 *    the web marked every instruction `en` (1.8-172). A guess or a clash with a row already in that
 *    language is reported, not written.
 * 2. Containers: a course by the votes of its tree (instructions, word translations, lesson
 *    variants of its latest version, modules included); a module or collection inside a course takes
 *    the course's language, one outside any course votes on its own tree.
 * 3. Exercises: the only instruction's language, else the containing course's, else the earliest
 *    instruction's, else the school's, else `uk`.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import {
  chooseCourseLanguage,
  chooseExerciseLanguage,
  guessTextLanguage,
  normalizeLanguageCode,
  type CourseLanguageChoice,
} from '../../src/shared/language/explanation-language-rules.js';

const apply = process.argv.includes('--apply');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` }),
});

interface InstructionRow {
  id: string;
  exercise_id: string;
  instruction_language: string;
  instruction_text: string;
  created_at: Date;
}
interface ContainerRow {
  id: string;
  slug: string | null;
  title: string;
  container_type: string;
  target_language: string;
  owner_school_id: string | null;
  base_language: string | null;
  created_at: Date;
}
interface ItemRow {
  container_id: string;
  item_type: string;
  item_id: string;
}

async function main(): Promise<void> {
  const instructions = await prisma.$queryRawUnsafe<InstructionRow[]>(
    `SELECT id, exercise_id, instruction_language, instruction_text, created_at FROM exercise_instructions`,
  );

  // ── 1. Labels ─────────────────────────────────────────────────────────────
  const relabels: Array<{ id: string; exerciseId: string; to: string; text: string }> = [];
  const unsure: Array<{ exerciseId: string; guess: string; text: string }> = [];
  const clashes: Array<{ exerciseId: string; guess: string; text: string }> = [];
  const languagesOf = new Map<string, Set<string>>();
  for (const row of instructions) {
    const set = languagesOf.get(row.exercise_id) ?? new Set<string>();
    set.add(row.instruction_language);
    languagesOf.set(row.exercise_id, set);
  }
  for (const row of instructions) {
    if (row.instruction_language !== 'en') continue;
    const guess = guessTextLanguage(row.instruction_text);
    if (guess.language === 'en') continue;
    const short = row.instruction_text.slice(0, 70);
    if (!guess.sure) {
      unsure.push({ exerciseId: row.exercise_id, guess: guess.language, text: short });
      continue;
    }
    if (languagesOf.get(row.exercise_id)?.has(guess.language)) {
      clashes.push({ exerciseId: row.exercise_id, guess: guess.language, text: short });
      continue;
    }
    languagesOf.get(row.exercise_id)?.add(guess.language);
    relabels.push({ id: row.id, exerciseId: row.exercise_id, to: guess.language, text: short });
    // Later passes read the label as it will be.
    row.instruction_language = guess.language;
  }

  // ── 2. Containers ─────────────────────────────────────────────────────────
  const containers = await prisma.$queryRawUnsafe<ContainerRow[]>(
    `SELECT id, slug, title, container_type::text AS container_type, target_language, owner_school_id,
            base_language, created_at
       FROM containers`,
  );
  // The latest version of each container: the highest number not archived, else the highest.
  const items = await prisma.$queryRawUnsafe<ItemRow[]>(
    `WITH latest AS (
       SELECT DISTINCT ON (container_id) id, container_id
         FROM container_versions
        ORDER BY container_id, (status = 'archived'), version_number DESC
     )
     SELECT l.container_id, i.item_type::text AS item_type, i.item_id
       FROM latest l JOIN container_items i ON i.container_version_id = l.id`,
  );
  const lessonExercises = await prisma.$queryRawUnsafe<Array<{ lesson_id: string; exercise_id: string }>>(
    `SELECT v.lesson_id, s.exercise_id FROM lesson_listening_stages s
       JOIN lesson_content_variants v ON v.id = s.lesson_content_variant_id
     UNION
     SELECT v.lesson_id, q.exercise_id FROM lesson_video_questions q
       JOIN lesson_content_variants v ON v.id = q.lesson_content_variant_id`,
  );
  const variantLanguages = await prisma.$queryRawUnsafe<Array<{ lesson_id: string; language: string }>>(
    `SELECT lesson_id, explanation_language AS language FROM lesson_content_variants WHERE deleted_at IS NULL`,
  );
  const wordLanguages = await prisma.$queryRawUnsafe<Array<{ list_id: string; language: string; n: number }>>(
    `SELECT i.vocabulary_list_id AS list_id, t.translation_language AS language, count(*)::int AS n
       FROM vocabulary_item_translations t JOIN vocabulary_items i ON i.id = t.vocabulary_item_id
      WHERE i.deleted_at IS NULL
      GROUP BY 1, 2`,
  );

  const itemsOf = groupBy(items, (i) => i.container_id);
  const exercisesOfLesson = groupBy(lessonExercises, (r) => r.lesson_id);
  const variantsOfLesson = groupBy(variantLanguages, (r) => r.lesson_id);
  const wordsOfList = groupBy(wordLanguages, (r) => r.list_id);
  const instructionsOf = groupBy(instructions, (r) => r.exercise_id);

  interface Tree {
    containers: Set<string>;
    exercises: Set<string>;
    lessons: Set<string>;
    lists: Set<string>;
  }
  const treeCache = new Map<string, Tree>();
  const treeOf = (rootId: string): Tree => {
    const cached = treeCache.get(rootId);
    if (cached) return cached;
    const tree: Tree = { containers: new Set(), exercises: new Set(), lessons: new Set(), lists: new Set() };
    const stack = [rootId];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (tree.containers.has(id)) continue;
      tree.containers.add(id);
      for (const item of itemsOf.get(id) ?? []) {
        if (item.item_type === 'container') stack.push(item.item_id);
        else if (item.item_type === 'exercise') tree.exercises.add(item.item_id);
        else if (item.item_type === 'lesson') tree.lessons.add(item.item_id);
        else if (item.item_type === 'vocabulary_list') tree.lists.add(item.item_id);
      }
    }
    for (const lessonId of tree.lessons) {
      for (const row of exercisesOfLesson.get(lessonId) ?? []) tree.exercises.add(row.exercise_id);
    }
    treeCache.set(rootId, tree);
    return tree;
  };
  const votesOf = (tree: Tree): Record<string, number> => {
    const votes: Record<string, number> = {};
    const add = (language: string, n = 1) => {
      votes[language] = (votes[language] ?? 0) + n;
    };
    for (const exerciseId of tree.exercises) {
      for (const row of instructionsOf.get(exerciseId) ?? []) add(row.instruction_language);
    }
    for (const listId of tree.lists) for (const row of wordsOfList.get(listId) ?? []) add(row.language, row.n);
    for (const lessonId of tree.lessons) for (const row of variantsOfLesson.get(lessonId) ?? []) add(row.language);
    return votes;
  };

  const schoolLanguage = await schoolLanguageReader();
  const courses = containers
    .filter((c) => c.container_type === 'course')
    .sort((a, b) => a.created_at.getTime() - b.created_at.getTime());

  const containerLanguage = new Map<string, string>();
  const courseReport: Array<{ container: ContainerRow; choice: CourseLanguageChoice }> = [];
  // The courses (oldest first) whose tree holds each container and exercise.
  const coursesOfContainer = new Map<string, string[]>();
  const coursesOfExercise = new Map<string, string[]>();
  for (const course of courses) {
    const tree = treeOf(course.id);
    const choice = chooseCourseLanguage(votesOf(tree), course.target_language, await schoolLanguage(course.owner_school_id));
    containerLanguage.set(course.id, choice.language);
    courseReport.push({ container: course, choice });
    for (const id of tree.containers) push(coursesOfContainer, id, course.id);
    for (const id of tree.exercises) push(coursesOfExercise, id, course.id);
  }
  const looseReport: Array<{ container: ContainerRow; choice: CourseLanguageChoice }> = [];
  const looseOfExercise = new Map<string, string[]>();
  for (const container of containers) {
    if (container.container_type === 'course') continue;
    const course = coursesOfContainer.get(container.id)?.find((id) => id !== container.id);
    if (course) {
      containerLanguage.set(container.id, containerLanguage.get(course)!);
      continue;
    }
    const tree = treeOf(container.id);
    const choice = chooseCourseLanguage(
      votesOf(tree),
      container.target_language,
      await schoolLanguage(container.owner_school_id),
    );
    containerLanguage.set(container.id, choice.language);
    looseReport.push({ container, choice });
    for (const id of tree.exercises) push(looseOfExercise, id, container.id);
  }

  // ── 3. Exercises ──────────────────────────────────────────────────────────
  const exercises = await prisma.$queryRawUnsafe<
    Array<{ id: string; owner_school_id: string | null; source_language: string | null }>
  >(`SELECT id, owner_school_id, source_language FROM exercises`);
  const exerciseLanguage = new Map<string, string>();
  const exerciseBasis: Record<string, number> = {};
  for (const exercise of exercises) {
    // A module outside any course stands in for the course (4 on dev, 20.12).
    const holders = coursesOfExercise.get(exercise.id) ?? looseOfExercise.get(exercise.id) ?? [];
    const choice = chooseExerciseLanguage(
      (instructionsOf.get(exercise.id) ?? []).map((r) => ({ language: r.instruction_language, createdAt: r.created_at })),
      holders.map((id) => containerLanguage.get(id)!),
      await schoolLanguage(exercise.owner_school_id),
    );
    exerciseLanguage.set(exercise.id, choice.language);
    const key = `${choice.basis} → ${choice.language}`;
    exerciseBasis[key] = (exerciseBasis[key] ?? 0) + 1;
  }

  // ── Report ────────────────────────────────────────────────────────────────
  console.log(`\n# Plan 100 — fill base_language / source_language (${apply ? 'APPLY' : 'dry run'})\n`);
  console.log(`## Labels: ${relabels.length} relabelled, ${unsure.length} unsure, ${clashes.length} clashes`);
  for (const r of relabels) console.log(`  en → ${r.to}  ${r.exerciseId}  «${r.text}»`);
  for (const r of unsure) console.log(`  unsure (${r.guess}, not written)  ${r.exerciseId}  «${r.text}»`);
  for (const r of clashes) console.log(`  clash (${r.guess} exists, not written)  ${r.exerciseId}  «${r.text}»`);

  const line = ({ container, choice }: { container: ContainerRow; choice: CourseLanguageChoice }) => {
    const votes = Object.entries(choice.counted).map(([l, n]) => `${l} ${n}`).join(' · ') || '—';
    const name = container.slug ?? `${container.title.slice(0, 40)} (${container.id.slice(0, 8)})`;
    const stored = container.base_language ? `  [stored: ${container.base_language}]` : '';
    console.log(`  ${choice.language}  ${choice.basis.padEnd(5)}  ${name}  — ${votes}${choice.disputed ? '  ⚠ disputed' : ''}${stored}`);
  };
  console.log(`\n## Courses (${courseReport.length})`);
  courseReport.forEach(line);
  console.log(`\n## Modules and collections outside any course (${looseReport.length})`);
  looseReport.forEach(line);
  console.log(`\n## Exercises (${exercises.length})`);
  for (const [key, n] of Object.entries(exerciseBasis).sort()) console.log(`  ${key}: ${n}`);

  const containersToFill = containers.filter((c) => c.base_language === null);
  const exercisesToFill = exercises.filter((e) => e.source_language === null);
  console.log(
    `\nTo write: ${relabels.length} labels, ${containersToFill.length}/${containers.length} containers, ` +
      `${exercisesToFill.length}/${exercises.length} exercises.`,
  );
  if (!apply) {
    console.log('Dry run — nothing written. Run with --apply to write.');
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      for (const r of relabels) {
        // Moves the row's draft fields with it: the label is the row's, not the text's.
        await tx.$executeRawUnsafe(
          `UPDATE exercise_instructions SET instruction_language = $1 WHERE id = $2::uuid AND instruction_language = 'en'`,
          r.to,
          r.id,
        );
      }
      for (const c of containersToFill) {
        await tx.$executeRawUnsafe(
          `UPDATE containers SET base_language = $1 WHERE id = $2::uuid AND base_language IS NULL`,
          containerLanguage.get(c.id),
          c.id,
        );
      }
      for (const e of exercisesToFill) {
        await tx.$executeRawUnsafe(
          `UPDATE exercises SET source_language = $1 WHERE id = $2::uuid AND source_language IS NULL`,
          exerciseLanguage.get(e.id),
          e.id,
        );
      }
    },
    { timeout: 120_000 },
  );
  console.log('Written.');
}

/** The school's own explanation language, asked once per school; null when unset or unreadable. */
async function schoolLanguageReader(): Promise<(schoolId: string | null) => Promise<string | null>> {
  const base = process.env.ORGANIZATION_SERVICE_URL;
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const cache = new Map<string, string | null>();
  let warned = false;
  return async (schoolId) => {
    if (!schoolId) return null;
    if (cache.has(schoolId)) return cache.get(schoolId)!;
    let language: string | null = null;
    if (base && token) {
      try {
        const res = await fetch(`${base}/api/v1/internal/schools/${schoolId}/explanation-language`, {
          headers: { 'x-internal-token': token },
        });
        if (res.ok) {
          const body = (await res.json()) as { language: string | null };
          language = body.language ? normalizeLanguageCode(body.language) : null;
        } else if (res.status !== 404 && !warned) {
          warned = true;
          console.warn(`! organization answered ${res.status}: schools' languages skipped`);
        }
      } catch (error) {
        if (!warned) {
          warned = true;
          console.warn(`! organization unreachable (${(error as Error).message}): schools' languages skipped`);
        }
      }
    } else if (!warned) {
      warned = true;
      console.warn('! ORGANIZATION_SERVICE_URL / INTERNAL_SERVICE_TOKEN not set: schools\' languages skipped');
    }
    cache.set(schoolId, language);
    return language;
  };
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) push(map, key(row), row);
  return map;
}

function push<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
