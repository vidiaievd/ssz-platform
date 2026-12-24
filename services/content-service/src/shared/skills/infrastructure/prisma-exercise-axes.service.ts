import { Injectable } from '@nestjs/common';
import { deriveSkills, elementsOf } from '@ssz/shared-kernel/skills';
import type {
  AtomRef,
  DeriveInput,
  DerivedProfile,
  Placement,
  RecipeElement,
} from '@ssz/shared-kernel/skills';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { AxesScope, IExerciseAxes } from '../domain/exercise-axes.port.js';
import { derivedTargetRows, withDerived } from '../../targets/derived-targets.js';

/**
 * Where the exercise is placed and what it practises, read once for a whole batch.
 *
 * Everything here is a bulk query keyed on a list of exercise ids: the coverage report
 * walks a course of 452 exercises, and a per-exercise round trip would turn one report
 * into two thousand statements.
 */
@Injectable()
export class PrismaExerciseAxesService implements IExerciseAxes {
  constructor(private readonly prisma: PrismaService) {}

  /** The axes of one exercise, or null when there is no such exercise. */
  async forExercise(exerciseId: string, scope: AxesScope = 'live'): Promise<DerivedProfile | null> {
    const derived = await this.forExercises([exerciseId], scope);
    return derived.get(exerciseId) ?? null;
  }

  /**
   * The axes of many exercises, keyed by id. Ids that do not resolve are simply absent —
   * a placement pointing at a deleted exercise is a gap in the catalogue, not an error
   * the caller has to handle to get the rest of its report.
   */
  async forExercises(
    exerciseIds: readonly string[],
    scope: AxesScope = 'live',
  ): Promise<Map<string, DerivedProfile>> {
    const out = new Map<string, DerivedProfile>();
    for (const [id, input] of await this.inputs(exerciseIds, scope))
      out.set(id, deriveSkills(input));
    return out;
  }

  /** The elements of many exercises — see the port. Same three queries, no more. */
  async elementsFor(
    exerciseIds: readonly string[],
    scope: AxesScope = 'live',
  ): Promise<Map<string, RecipeElement[]>> {
    const out = new Map<string, RecipeElement[]>();
    for (const [id, input] of await this.inputs(exerciseIds, scope)) out.set(id, elementsOf(input));
    return out;
  }

  /** Everything the kernel needs to judge each exercise, read in one batch. */
  private async inputs(
    exerciseIds: readonly string[],
    scope: AxesScope,
  ): Promise<Map<string, DeriveInput>> {
    const ids = [...new Set(exerciseIds)];
    const out = new Map<string, DeriveInput>();
    if (ids.length === 0) return out;

    const [exercises, placements, atoms] = await Promise.all([
      this.prisma.exercise.findMany({
        where: { id: { in: ids }, deletedAt: null },
        select: {
          id: true,
          content: true,
          draftContent: true,
          draftUpdatedAt: true,
          skillsOverride: true,
          focusOverride: true,
          overrideSetAt: true,
          template: { select: { code: true } },
        },
      }),
      this.placements(ids),
      this.atoms(ids, scope),
    ]);

    for (const exercise of exercises) {
      // The draft columns only hold a document when `draft_updated_at` is set — the same
      // flag the entity mapper reads. Falling back to the live document rather than to an
      // empty one means an exercise nobody has edited counts identically in both scopes.
      const content =
        scope === 'draft' && exercise.draftUpdatedAt !== null
          ? exercise.draftContent
          : exercise.content;

      out.set(exercise.id, {
        templateCode: exercise.template.code,
        content,
        atoms: atoms.get(exercise.id) ?? [],
        placement: placements.get(exercise.id) ?? null,
        override:
          exercise.overrideSetAt === null
            ? null
            : {
                skills: exercise.skillsOverride,
                focus: exercise.focusOverride,
                setAt: exercise.overrideSetAt,
              },
      });
    }

    return out;
  }

  /**
   * How each exercise stands in its lesson.
   *
   * Two tables, because those are the only two places the schema links an exercise to a
   * lesson variant by foreign key: `LessonListeningStage` and `LessonVideoQuestion`. An
   * exercise sitting in a module through `ContainerItem` has no lesson to speak of, and
   * therefore no placement — its template decides.
   *
   * Prisma returns enum member NAMES, not their `@map` values: `AUDIO`, not `audio`, and
   * `GAP_FILL`, not `gap_fill`. The kernel speaks the mapped form, so both are lowered on
   * the way through — casting the raw name would compile and then match nothing.
   */
  private async placements(ids: string[]): Promise<Map<string, Placement>> {
    const [stages, videoQuestions] = await Promise.all([
      this.prisma.lessonListeningStage.findMany({
        where: { exerciseId: { in: ids } },
        select: {
          exerciseId: true,
          stageType: true,
          variant: { select: { lesson: { select: { kind: true } } } },
        },
      }),
      this.prisma.lessonVideoQuestion.findMany({
        where: { exerciseId: { in: ids } },
        select: {
          exerciseId: true,
          variant: { select: { lesson: { select: { kind: true } } } },
        },
      }),
    ]);

    const out = new Map<string, Placement>();

    for (const stage of stages) {
      out.set(stage.exerciseId, {
        listeningStage: stage.stageType === 'GAP_FILL' ? 'gap_fill' : 'comprehension',
        lessonKind: lessonKind(stage.variant.lesson.kind),
      });
    }

    for (const question of videoQuestions) {
      // A listening stage already answers the question, and it answers it more precisely;
      // an exercise reused as both is authoring gone sideways, not a case to arbitrate.
      if (out.has(question.exerciseId)) continue;
      out.set(question.exerciseId, {
        videoQuestion: true,
        lessonKind: lessonKind(question.variant.lesson.kind),
      });
    }

    return out;
  }

  /**
   * What each exercise is about, by element where the catalogue says so.
   *
   * `ExerciseItemTarget` carries the element key, and the element key is what turns the
   * subject from a flag into a share: a set of three vocabulary questions and five
   * grammar ones is three-eighths vocabulary, not "both subjects, equally" (plan 64,
   * decision H). `ContentRelation` cannot say that — its edges hang off the exercise as
   * a whole — so it stays as the fallback for exercises nobody has addressed yet, which
   * is most of the catalogue. For a rule the fallback is its exercise pool as well: that is
   * what the editor writes when an exercise is attached to a rule (plan 101, step 36a).
   *
   * Per exercise rather than globally: an exercise with one target and four untargeted
   * relations is an exercise that has been addressed, and mixing the two graphs would
   * weigh the four rows nobody wrote as elements.
   *
   * The targets a document makes by itself join the author's (plan 69, Q1-B): a dictionary row
   * of an inflection table is about its word on every cell it asks, and an exercise with only
   * those is an addressed exercise too.
   */
  private async atoms(ids: string[], scope: AxesScope): Promise<Map<string, AtomRef[]>> {
    const [rows, derived] = await Promise.all([
      this.prisma.exerciseItemTarget.findMany({
        // A speech task is not an atom: an exercise with only that is still unaddressed.
        where: { exerciseId: { in: ids }, atomType: { not: 'SPEECH_TASK' } },
        select: { exerciseId: true, itemKey: true, atomType: true, atomId: true },
      }),
      derivedTargetRows(this.prisma, ids, scope),
    ]);
    const targets = withDerived(rows, derived);

    const out = new Map<string, AtomRef[]>();
    for (const target of targets) {
      const list = out.get(target.exerciseId) ?? [];
      // Prisma hands back the enum member NAME (`VOCABULARY_ITEM`), not its `@map` value;
      // the kernel reads the mapped form, and casting the raw name would match nothing.
      list.push({
        atomType: target.atomType.toLowerCase(),
        atomId: target.atomId,
        itemKey: target.itemKey,
      });
      out.set(target.exerciseId, list);
    }

    const unaddressed = ids.filter((id) => !out.has(id));
    if (unaddressed.length === 0) return out;

    const [relations, pool] = await Promise.all([
      this.prisma.contentRelation.findMany({
        where: {
          targetType: 'EXERCISE',
          targetId: { in: unaddressed },
          relationKind: 'PRACTICED_BY',
          // A text is a source too (plan 101, step 36), and it says where the exercise stands,
          // not what it is about.
          sourceType: { in: ['VOCABULARY_ITEM', 'GRAMMAR_RULE'] },
        },
        select: { sourceType: true, sourceId: true, targetId: true },
      }),
      this.prisma.grammarRuleExercisePool.findMany({
        where: { exerciseId: { in: unaddressed }, grammarRule: { deletedAt: null } },
        select: { grammarRuleId: true, exerciseId: true },
      }),
    ]);

    // One entry per atom: a seeded rule stands in both tables, and counting it twice would
    // weigh the grammar of the exercise double.
    const seen = new Set<string>();
    const add = (exerciseId: string, atomType: string, atomId: string): void => {
      const key = `${exerciseId}|${atomType}|${atomId}`;
      if (seen.has(key)) return;
      seen.add(key);
      const list = out.get(exerciseId) ?? [];
      // No element key — both tables speak about the exercise, and saying otherwise would
      // invent elements.
      list.push({ atomType, atomId });
      out.set(exerciseId, list);
    };
    // Lowered for the same reason as the enums above: the kernel reads `atomType` as the
    // mapped value (`grammar_rule`, `vocabulary_item`).
    for (const row of relations) add(row.targetId, row.sourceType.toLowerCase(), row.sourceId);
    for (const row of pool) add(row.exerciseId, 'grammar_rule', row.grammarRuleId);
    return out;
  }
}

function lessonKind(kind: string): Placement['lessonKind'] {
  const lowered = kind.toLowerCase();
  return lowered === 'text' || lowered === 'video' || lowered === 'audio' || lowered === 'live'
    ? lowered
    : null;
}
