import { derivedTargetsOf } from '@ssz/shared-kernel/exercise-items';
import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import type { DerivedProfile } from '@ssz/shared-kernel/skills';
import { GetExerciseEnvelopeQuery } from './get-exercise-envelope.query.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { ExerciseDomainError } from '../../../domain/exceptions/exercise-domain.exceptions.js';
import { EXERCISE_REPOSITORY } from '../../../domain/repositories/exercise.repository.interface.js';
import type { IExerciseRepository } from '../../../domain/repositories/exercise.repository.interface.js';
import { EXERCISE_TEMPLATE_REPOSITORY } from '../../../../exercise-template/domain/repositories/exercise-template.repository.interface.js';
import type { IExerciseTemplateRepository } from '../../../../exercise-template/domain/repositories/exercise-template.repository.interface.js';
import { studentSafeContent } from '../../../domain/services/student-safe-content.js';
import { EXERCISE_AXES } from '../../../../../shared/skills/domain/exercise-axes.port.js';
import type { IExerciseAxes } from '../../../../../shared/skills/domain/exercise-axes.port.js';
import { EXERCISE_ITEM_TARGET_REPOSITORY } from '../../../domain/repositories/exercise-item-target.repository.interface.js';
import type { IExerciseItemTargetRepository } from '../../../domain/repositories/exercise-item-target.repository.interface.js';
import { AtomType } from '../../../domain/value-objects/atom-type.vo.js';
import { toPublicTargets } from '../../../../../shared/grammar-atoms/atom-address.js';
import { pickByInstructionLanguage } from '../../../domain/services/instruction-language-order.js';

export interface ExerciseEnvelope {
  exercise: {
    id: string;
    templateCode: string;
    targetLanguage: string;
    /** The language the exercise's texts are written in (plan 100, Р3). */
    sourceLanguage: string;
    difficultyLevel: string;
    content: Record<string, unknown>;
    // null when query.mode === 'graded' — withheld so the client can't read it.
    expectedAnswers: Record<string, unknown> | null;
    answerCheckSettings: Record<string, unknown> | null;
  };
  template: {
    code: string;
    contentSchema: unknown;
    answerSchema: unknown;
    defaultCheckSettings: Record<string, unknown> | null;
    supportedLanguages: string[] | null;
  };
  instruction: {
    language: string;
    text: string;
    hint: string | null;
    overrides: Record<string, unknown> | null;
  } | null;
  /**
   * What this exercise trains — plan 55 §3.6.
   *
   * Carried here rather than fetched separately because the engine already makes this
   * call at the start of every attempt, and the axes have to be snapshotted onto the
   * attempt at the same instant `practicedAtoms` is: an exercise that is moved out of a
   * listening lesson next week must not retroactively change what last week's attempt
   * says it exercised.
   *
   * Always the live document's axes. The engine grades against what the learner was
   * served, so the unreleased edit is not this call's business.
   */
  axes: DerivedProfile;
  /**
   * What each piece of this exercise is about — plan 63 §2 D.
   *
   * Here for the same reason the axes are: the engine snapshots the address onto the
   * attempt at the instant it starts, so that re-anchoring a gap next month cannot rewrite
   * what this attempt proved. An unaddressed exercise answers with an empty list, which is
   * the state most of the catalogue is in and not a failure.
   *
   * The live document's targets, not the draft's: the learner is answering what was
   * published, and an address is only meaningful against the document it was written for.
   */
  /**
   * What the learner is asked to do with words (plan 103). `criteria` is the reviewer's: the
   * engine never passes it to the learner before the hand-in.
   */
  speechTasks: Array<{
    itemKey: string | null;
    taskKey: string;
    criteria: { yes: string; partly: string } | null;
  }>;
  targets: Array<{
    /** The template's own name for the piece; `null` addresses the exercise as a whole. */
    itemKey: string | null;
    atomType: string;
    /** A linked grammar atom goes out under its catalogue key (plan 101, Р4). */
    atomId: string;
    role: string;
    /** The course's own atom behind such a key; absent everywhere else. */
    courseAtomId?: string;
  }>;
}

@QueryHandler(GetExerciseEnvelopeQuery)
export class GetExerciseEnvelopeHandler implements IQueryHandler<
  GetExerciseEnvelopeQuery,
  Result<ExerciseEnvelope, ExerciseDomainError>
> {
  constructor(
    @Inject(EXERCISE_REPOSITORY)
    private readonly exerciseRepo: IExerciseRepository,
    @Inject(EXERCISE_TEMPLATE_REPOSITORY)
    private readonly templateRepo: IExerciseTemplateRepository,
    @Inject(EXERCISE_AXES)
    private readonly axes: IExerciseAxes,
    @Inject(EXERCISE_ITEM_TARGET_REPOSITORY)
    private readonly itemTargets: IExerciseItemTargetRepository,
  ) {}

  async execute(
    query: GetExerciseEnvelopeQuery,
  ): Promise<Result<ExerciseEnvelope, ExerciseDomainError>> {
    const exercise = await this.exerciseRepo.findById(query.exerciseId, true);
    if (!exercise || exercise.deletedAt !== null) {
      return Result.fail(ExerciseDomainError.EXERCISE_NOT_FOUND);
    }

    const template = await this.templateRepo.findById(exercise.exerciseTemplateId);
    if (!template) {
      return Result.fail(ExerciseDomainError.EXERCISE_NOT_FOUND);
    }

    // The exercise was found a moment ago, so this cannot miss; the fallback exists so
    // that a race with a delete degrades to empty axes rather than to a failed attempt.
    const axes = (await this.axes.forExercise(query.exerciseId)) ?? {
      skills: [],
      input: 'none' as const,
      output: 'none' as const,
      focus: [],
      focusWeights: {},
      form: 'unknown' as const,
      modality: 'unknown' as const,
      skillSource: 'unknown' as const,
      focusSource: 'unknown' as const,
      modalitySource: 'unknown' as const,
    };

    // Not resolved against the atoms here: a target whose atom has been retired is the
    // editor's problem to show, and an attempt that refused to start over one would punish
    // the learner for an author's housekeeping. The consumer skips what it cannot place.
    const all = await this.itemTargets.findByExerciseId(query.exerciseId);
    // Speech tasks go out on their own field: `targets` feed review cards and evidence, and a
    // speech task has neither (plan 103, §3 rule 5).
    const rows = all.filter((target) => target.atomType !== AtomType.SPEECH_TASK);
    const speechTasks = all
      .filter((target) => target.atomType === AtomType.SPEECH_TASK)
      .map((target) => ({
        itemKey: target.itemKey,
        taskKey: target.atomId,
        criteria: target.criteria,
      }));
    const addresses = await this.itemTargets.addressesOf(
      rows
        .filter((target) => target.atomType === AtomType.GRAMMAR_RULE_ATOM)
        .map((target) => target.atomId),
    );
    const explicit = toPublicTargets(
      rows.map((target) => ({
        itemKey: target.itemKey,
        atomType: target.atomType as string,
        atomId: target.atomId,
        role: target.role as string,
      })),
      addresses,
    );
    // Plus what the published document addresses by itself (plan 69, Q1-B): a dictionary row of
    // an inflection table names its word on each cell it asks. An author's row for the same
    // address wins — they may have said the word is the focus.
    const written = new Set(explicit.map((t) => `${t.itemKey ?? ''}|${t.atomType}|${t.atomId}`));
    const targets = [
      ...explicit,
      ...derivedTargetsOf(exercise.templateCode, exercise.content, exercise.expectedAnswers).filter(
        (t) => !written.has(`${t.itemKey}|${t.atomType}|${t.atomId}`),
      ),
    ];

    // The learner's language, then the exercise's own, then English, then any (plan 100, Р4).
    const picked = pickByInstructionLanguage(
      exercise.instructions ?? [],
      (i) => i.instructionLanguage,
      query.preferredInstructionLanguage,
      exercise.sourceLanguage,
    );

    return Result.ok({
      exercise: {
        id: exercise.id,
        templateCode: exercise.templateCode,
        targetLanguage: exercise.targetLanguage,
        sourceLanguage: exercise.sourceLanguage,
        difficultyLevel: exercise.difficultyLevel,
        // `graded` is the learner's envelope: the engine will do the grading, so
        // the client gets neither the expected answers nor — for the template
        // that keeps its answers inside the sentences — the raw content.
        content:
          query.mode === 'graded'
            ? studentSafeContent(exercise.templateCode, exercise.content, exercise.expectedAnswers)
            : exercise.content,
        expectedAnswers: query.mode === 'graded' ? null : exercise.expectedAnswers,
        answerCheckSettings: exercise.answerCheckSettings,
      },
      template: {
        code: template.code,
        contentSchema: template.contentSchema,
        answerSchema: template.answerSchema,
        defaultCheckSettings: template.defaultCheckSettings,
        supportedLanguages: template.supportedLanguages,
      },
      axes,
      targets,
      speechTasks,
      instruction: picked
        ? {
            language: picked.instructionLanguage,
            text: picked.instructionText,
            hint: picked.hintText,
            overrides: picked.textOverrides,
          }
        : null,
    });
  }
}
