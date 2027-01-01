import type { AttemptModel } from '../../../../../generated/prisma/models/Attempt.js';
import { Attempt, SELF_RATINGS, type SelfRating } from '../../domain/entities/attempt.entity.js';
import { readAiAdvisory, type AiAdvisory } from '../../domain/ai-advisory.js';
import { readSpeechTasks } from '../../domain/speech-task.js';
import type {
  AttemptItemTarget,
  AttemptReviewAiPolicy,
  ProvisionalAiVerdict,
  WorkContext,
} from '../../domain/entities/attempt.entity.js';
import type { Focus, Modality, Skill } from '@ssz/contracts';
import { readSpeakingSnapshot, TEMPLATE_CODE as READ_ALOUD } from '@ssz/shared-kernel/read-aloud';
import { readRubricMarks, readRubricSnapshot, type RubricSnapshot } from '@ssz/shared-kernel/writing-task';
import { readPlacement } from '../../../../shared/application/services/sentence-schema-rows.js';
import type {
  AnsweredQuestion,
  AttemptStatus,
  CheckedRow,
  CheckMode,
  PickedOption,
  DifficultyLevel,
  ExercisePathSnapshot,
  PracticedAtom,
  ReviewDecision,
} from '../../domain/entities/attempt.entity.js';

/**
 * Read the handed-in answers back, defensively.
 *
 * Read rather than cast, for the same reason the rubric columns below are: the domain
 * refuses a second answer to a question it already holds, and that refusal is only as
 * good as the list it checks against. A row that turned out to hold something else would
 * cast to a truthy array of undefined `questionId`s, and every repeat would slip through.
 * `answeredAt` is revived from its JSON string — a `Date` does not survive the column.
 */
function readAnsweredQuestions(value: unknown): AnsweredQuestion[] {
  if (!Array.isArray(value)) return [];

  const out: AnsweredQuestion[] = [];
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue;
    const { questionId, text, verdict, answeredAt } = raw as Record<string, unknown>;
    if (typeof questionId !== 'string' || questionId === '') continue;
    out.push({
      questionId,
      text: typeof text === 'string' ? text : '',
      verdict: verdict === 'pass' || verdict === 'partial' ? verdict : 'fail',
      answeredAt: typeof answeredAt === 'string' ? new Date(answeredAt) : new Date(0),
    });
  }
  return out;
}

/**
 * The per-sentence state of a `sentence_schema` set, read rather than cast.
 *
 * Same reason as the list above, with one field that matters more: `revealed` decides
 * whether the sentence scores at all, so a row that turned out to hold something else
 * must read as "not revealed and not solved" — an honest fresh sentence — rather than as
 * a truthy object whose flags are `undefined`. `checkedAt` is revived from its JSON
 * string; a `Date` does not survive the column.
 */
function readCheckedRows(value: unknown): CheckedRow[] {
  if (!Array.isArray(value)) return [];

  const out: CheckedRow[] = [];
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue;
    const { rowId, attempts, placement, solved, revealed, checkedAt } = raw as Record<
      string,
      unknown
    >;
    if (typeof rowId !== 'string' || rowId === '') continue;
    out.push({
      rowId,
      attempts: typeof attempts === 'number' && attempts > 0 ? attempts : 1,
      placement: readPlacement(placement) ?? {},
      solved: solved === true,
      revealed: revealed === true,
      checkedAt: typeof checkedAt === 'string' ? new Date(checkedAt) : new Date(0),
    });
  }
  return out;
}

/**
 * The per-question pick state of a `multiple_choice` set, read rather than cast.
 *
 * Same reason as the two lists above, and with two fields that carry the score outright:
 * `picks` decides which try a question was taken on — only the first one counts — and
 * `closed` is what refuses a pick past the budget. A row that turned out to hold
 * something else must read as an honest untouched question rather than as a truthy object
 * whose `picks` is `undefined` and whose `closed` is falsy in one place and thrown on in
 * another. `pickedAt` is revived from its JSON string; a `Date` does not survive the
 * column.
 */
function readPickedOptions(value: unknown): PickedOption[] {
  if (!Array.isArray(value)) return [];

  const out: PickedOption[] = [];
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue;
    const { questionId, picks, eliminated, correct, closed, revealed, pickedAt } = raw as Record<
      string,
      unknown
    >;
    if (typeof questionId !== 'string' || questionId === '') continue;
    out.push({
      questionId,
      picks: readIds(picks),
      eliminated: readIds(eliminated),
      correct: correct === true,
      closed: closed === true,
      revealed: revealed === true,
      pickedAt: typeof pickedAt === 'string' ? new Date(pickedAt) : new Date(0),
    });
  }
  return out;
}

function readIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

/**
 * A `read_aloud` snapshot carries more than an essay's: the mode the work was recorded under and
 * who may see each criterion. The essay's reader drops both, and the next whole-row save then
 * wrote the row back without them (plan 91, 1.8-204).
 */
function readSnapshot(templateCode: string, value: unknown): RubricSnapshot | null {
  return templateCode === READ_ALOUD ? readSpeakingSnapshot(value) : readRubricSnapshot(value);
}

export class AttemptMapper {
  static toDomain(row: AttemptModel): Attempt {
    return Attempt.reconstitute({
      id: row.id,
      userId: row.userId,
      exerciseId: row.exerciseId,
      assignmentId: row.assignmentId,
      enrollmentId: row.enrollmentId,
      templateCode: row.templateCode,
      targetLanguage: row.targetLanguage,
      difficultyLevel: row.difficultyLevel as DifficultyLevel,
      checkMode: row.checkMode as CheckMode,
      practicedAtoms: (row.practicedAtoms as PracticedAtom[] | null) ?? [],
      // Read back as the union they were written as. Nothing validates them on the way
      // in — Content Service derives them from a closed vocabulary, and a column that
      // somehow held a stranger would only make an attempt refuse to load.
      skills: (row.skills ?? []) as Skill[],
      focus: (row.focus ?? []) as Focus[],
      // Same treatment as `practicedAtoms`: written by this service from a closed
      // vocabulary, and an attempt that refused to load over a stranger in the column
      // would cost the learner their work rather than protect anything.
      itemTargets: (row.itemTargets as AttemptItemTarget[] | null) ?? [],
      speechTasks: readSpeechTasks(row.speechTasks),
      ephemeral: row.ephemeral,
      modality: (row.modality as Modality | null) ?? 'unknown',
      workContext: (row.workContext as WorkContext | null) ?? null,
      lessonId: row.lessonId,
      status: row.status as AttemptStatus,
      score: row.score,
      passed: row.passed,
      timeSpentSeconds: row.timeSpentSeconds,
      submittedAnswer: row.submittedAnswer,
      validationDetails: row.validationDetails,
      feedback: row.feedback,
      answerHash: row.answerHash,
      revisionCount: row.revisionCount,
      recheckCount: row.recheckCount,
      answersRevealed: row.answersRevealed,
      selfChecksUsed: row.selfChecksUsed,
      startedAt: row.startedAt,
      submittedAt: row.submittedAt,
      scoredAt: row.scoredAt,
      reviewedByUserId: row.reviewedByUserId,
      reviewedAt: row.reviewedAt,
      reviewComment: row.reviewComment,
      reviewDecisions: (row.reviewDecisions as ReviewDecision[] | null) ?? null,
      schoolId: row.schoolId,
      containerId: row.containerId,
      groupId: row.groupId,
      exercisePath: row.exercisePath as ExercisePathSnapshot | null,
      reviewClaimedBy: row.reviewClaimedBy,
      reviewClaimedAt: row.reviewClaimedAt,
      previousAttemptId: row.previousAttemptId,
      autoPassedItems: row.autoPassedItems,
      totalItems: row.totalItems,
      draftAnswer: row.draftAnswer,
      draftSavedAt: row.draftSavedAt,
      answeredQuestions: readAnsweredQuestions(row.answeredQuestions),
      checkedRows: readCheckedRows(row.checkedRows),
      pickedOptions: readPickedOptions(row.pickedOptions),
      // Left as it is: the kernel's `readDraw` reads it where it is used, and drops what it
      // cannot read rather than refusing to load the attempt.
      probeDraw: row.probeDraw,
      recordedOffline: row.recordedOffline,
      // Read rather than cast, unlike the columns above. These two decide how the
      // submission is graded at all: a snapshot cast out of a JSON column that turned
      // out not to hold criteria would still be truthy, and the review handler would
      // take the rubric branch on it. The kernel's readers answer null for anything
      // that is not a usable rubric, which is the honest "grade this one out of items".
      rubricMarks: row.rubricMarks === null ? null : readRubricMarks(row.rubricMarks),
      rubricSnapshot: readSnapshot(row.templateCode, row.rubricSnapshot),
      reviewAiPolicy: readReviewAiPolicy(row),
      provisionalAiVerdict: readProvisionalAiVerdict(row.reviewAiVerdict),
      reviewStartedAt: row.reviewStartedAt,
      reviewHandlingSeconds: row.reviewHandlingSeconds,
      // Left as it is: the session domain reads it and refuses what it cannot read.
      sessionState: row.sessionState,
      selfRating: readSelfRating(row.selfRating),
      selfRatedAt: row.selfRatedAt,
      aiAdvisory: readAiAdvisory(row.aiAdvisory),
      assistedChecks: row.assistedChecks,
    });
  }

  /**
   * The row to write. `aiAdvisory` is left out unless the record moved in this unit of work
   * (`Attempt.aiAdvisoryChanged`): a whole-row save of the learner's rating must not put back
   * a stale copy over the review ai-service has just written.
   *
   * `assistedChecks` is never written here (plan 91, 1.8-95): a rehearsal counts it straight on
   * the row while the learner may be saving a draft from a copy read before, and that save must
   * not put the old count back. A new row takes the column's default.
   */
  static toPersistence(
    attempt: Attempt,
  ): Omit<AttemptModel, 'aiAdvisory' | 'assistedChecks'> & { aiAdvisory?: AttemptModel['aiAdvisory'] } {
    return {
      ...(attempt.aiAdvisoryChanged && attempt.aiAdvisory !== null
        ? { aiAdvisory: advisoryJson(attempt.aiAdvisory) }
        : {}),
      id: attempt.id,
      userId: attempt.userId,
      exerciseId: attempt.exerciseId,
      assignmentId: attempt.assignmentId,
      enrollmentId: attempt.enrollmentId,
      templateCode: attempt.templateCode,
      targetLanguage: attempt.targetLanguage,
      difficultyLevel: attempt.difficultyLevel as AttemptModel['difficultyLevel'],
      checkMode: attempt.checkMode as AttemptModel['checkMode'],
      practicedAtoms: attempt.practicedAtoms as unknown as AttemptModel['practicedAtoms'],
      skills: attempt.skills,
      focus: attempt.focus,
      itemTargets: attempt.itemTargets as unknown as AttemptModel['itemTargets'],
      speechTasks: attempt.speechTasks as unknown as AttemptModel['speechTasks'],
      ephemeral: attempt.ephemeral,
      modality: attempt.modality,
      workContext: attempt.workContext,
      lessonId: attempt.lessonId,
      status: attempt.status as AttemptModel['status'],
      score: attempt.scoreValue,
      passed: attempt.passed,
      timeSpentSeconds: attempt.timeSpentSeconds,
      submittedAnswer: attempt.submittedAnswer ?? null,
      validationDetails: attempt.validationDetails ?? null,
      feedback: attempt.feedback ?? null,
      answerHash: attempt.answerHash,
      revisionCount: attempt.revisionCount,
      recheckCount: attempt.recheckCount,
      answersRevealed: attempt.answersRevealed,
      selfChecksUsed: attempt.selfChecksUsed,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      scoredAt: attempt.scoredAt,
      reviewedByUserId: attempt.reviewedByUserId,
      reviewedAt: attempt.reviewedAt,
      reviewComment: attempt.reviewComment,
      reviewDecisions:
        attempt.reviewDecisions as unknown as AttemptModel['reviewDecisions'],
      schoolId: attempt.schoolId,
      containerId: attempt.containerId,
      groupId: attempt.groupId,
      exercisePath: attempt.exercisePath as unknown as AttemptModel['exercisePath'],
      reviewClaimedBy: attempt.reviewClaimedBy,
      reviewClaimedAt: attempt.reviewClaimedAt,
      previousAttemptId: attempt.previousAttemptId,
      autoPassedItems: attempt.autoPassedItems,
      totalItems: attempt.totalItems,
      draftAnswer: attempt.draftAnswer as AttemptModel['draftAnswer'],
      draftSavedAt: attempt.draftSavedAt,
      answeredQuestions:
        attempt.answeredQuestions as unknown as AttemptModel['answeredQuestions'],
      checkedRows: attempt.checkedRows as unknown as AttemptModel['checkedRows'],
      pickedOptions: attempt.pickedOptions as unknown as AttemptModel['pickedOptions'],
      probeDraw: (attempt.probeDraw ?? null) as AttemptModel['probeDraw'],
      recordedOffline: attempt.recordedOffline,
      rubricMarks: attempt.rubricMarks as unknown as AttemptModel['rubricMarks'],
      rubricSnapshot: attempt.rubricSnapshot as unknown as AttemptModel['rubricSnapshot'],
      reviewAiMode: attempt.reviewAiPolicy?.mode ?? null,
      reviewAutoAcceptAt: attempt.reviewAiPolicy?.autoAcceptAt ?? null,
      reviewTeacherDrawn: attempt.reviewAiPolicy?.teacherDrawn ?? null,
      reviewAiVerdict: attempt.provisionalAiVerdict as unknown as AttemptModel['reviewAiVerdict'],
      reviewStartedAt: attempt.reviewStartedAt,
      reviewHandlingSeconds: attempt.reviewHandlingSeconds,
      sessionState: (attempt.sessionState ?? null) as AttemptModel['sessionState'],
      selfRating: attempt.selfRating,
      selfRatedAt: attempt.selfRatedAt,
    };
  }

  /** The advisory column alone, for the settling write. */
  static advisoryToPersistence(advisory: AiAdvisory): AttemptModel['aiAdvisory'] {
    return advisoryJson(advisory);
  }
}

/** Dates as ISO strings — the column is JSON; `readAiAdvisory` turns them back. */
function advisoryJson(advisory: AiAdvisory): AttemptModel['aiAdvisory'] {
  return {
    ...advisory,
    requestedAt: advisory.requestedAt.toISOString(),
    settledAt: advisory.settledAt?.toISOString() ?? null,
    availableAt: advisory.availableAt?.toISOString() ?? null,
  } as unknown as AttemptModel['aiAdvisory'];
}

/** A mode the engine does not know reads as none: the work is a teacher's, as before plan 80. */
function readReviewAiPolicy(
  row: Pick<AttemptModel, 'reviewAiMode' | 'reviewAutoAcceptAt' | 'reviewTeacherDrawn'>,
): AttemptReviewAiPolicy | null {
  if (row.reviewAiMode !== 'ai_then_teacher' && row.reviewAiMode !== 'ai_with_sampling') return null;
  return {
    mode: row.reviewAiMode,
    autoAcceptAt: row.reviewAutoAcceptAt,
    teacherDrawn: row.reviewTeacherDrawn ?? false,
  };
}

/** The column as the entity wrote it; `at` comes back from JSON as a string. */
function readProvisionalAiVerdict(value: AttemptModel['reviewAiVerdict']): ProvisionalAiVerdict | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const stored = value as unknown as Omit<ProvisionalAiVerdict, 'at'> & { at: string };
  if (stored.outcome !== 'approved' && stored.outcome !== 'returned') return null;
  return { ...stored, decisions: stored.decisions ?? [], at: new Date(stored.at) };
}

/** A value the engine did not write reads as no rating: the learner may still give one. */
function readSelfRating(value: string | null): SelfRating | null {
  return (SELF_RATINGS as readonly string[]).includes(value ?? '') ? (value as SelfRating) : null;
}
