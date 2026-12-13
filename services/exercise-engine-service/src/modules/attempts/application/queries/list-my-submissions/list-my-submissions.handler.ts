import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { advisoryView, type AdvisoryViewStatus } from '../../../domain/ai-advisory.js';
import { Inject } from '@nestjs/common';
import { ListMySubmissionsQuery } from './list-my-submissions.query.js';
import { encodeMySubmissionsCursor } from './my-submissions-cursor.js';
import {
  ATTEMPT_REPOSITORY,
  type IAttemptRepository,
} from '../../../domain/repositories/attempt.repository.js';
import type {
  Attempt,
  ExercisePathSnapshot,
  PendingAiVerdict,
  SelfRating,
} from '../../../domain/entities/attempt.entity.js';

/** `self` — closed by the learner's own rating, nobody reviews it (plan 96, П-15). */
export type MySubmissionEntryStatus = 'pending' | 'returned' | 'approved' | 'self';

/** The reviewer's word on a submission, as this screen may say it — no per-item detail. */
export interface MySubmissionDecision {
  verdict: 'approved' | 'returned';
  /**
   * A teacher, or a model reviewing the work of a learner nobody reviews (plan 79, 2.3) —
   * which the learner's screen must say, and which has no person to name.
   */
  by: 'teacher' | 'ai';
  /** The teacher; null for a model's verdict. */
  byUserId: string | null;
  at: Date;
  comment: string | null;
  /**
   * The teacher sent or edited a model's draft rather than writing from scratch (plan 79,
   * `review_draft`) — the learner is told so. Always false on a model's own verdict.
   */
  aiDrafted: boolean;
  /**
   * A model's verdict at a school that counted by itself — the term ran out with no
   * teacher's answer (plan 80, step 4): «засчитано автоматически». A teacher may still
   * answer it, and then the row is theirs. Always false on a teacher's verdict.
   */
  acceptedAtTerm: boolean;
}

export interface MySubmissionEntry {
  attemptId: string;
  exerciseId: string;
  /**
   * Which template the work was done in — `writing_task`, `translate_to_target`, …
   *
   * The learner's screen forks on it: an essay is written again in the card it came back
   * in, while a set of sentences needs the runner it was typed in — its own keyboard pad,
   * its self-check, its item-by-item layout (plan 47.3). Not a secret in any sense: it is
   * the kind of exercise, which the learner was looking at when they did it.
   */
  templateCode: string;
  /**
   * The language the exercise was answered in, as snapshotted on the attempt.
   *
   * A second attempt has to be started before it can be submitted, and starting one names
   * a language — the learner's screen would otherwise have to guess at it, or fetch the
   * exercise only to read one field off it (47.3).
   */
  targetLanguage: string;
  /** Course · module · exercise as they read when the learner started (§0.3). */
  exercisePath: ExercisePathSnapshot | null;
  containerId: string | null;
  /**
   * The module the exercise sat in when started — where a new attempt is made from. Null on
   * attempts older than the snapshot's `moduleId`, or never placed in a course.
   */
  unitId: string | null;
  /**
   * The school the attempt was submitted under, snapshotted at start (44.4).
   *
   * On the list because the response time a learner is owed is the school's promise
   * unless the course overrides it, and this list crosses schools — a screen resolving
   * one promise for the whole page would quote one school's word over another's.
   */
  schoolId: string | null;
  submittedAt: Date;
  status: MySubmissionEntryStatus;
  attemptNo: number;
  decision: MySubmissionDecision | null;
  /**
   * A model's verdict given while the school's teacher is awaited (plan 80): the learner
   * reads it at once, labelled as not counting yet. Only on `pending` rows.
   */
  provisional: PendingAiVerdict | null;
  /** A model reads this work before the teacher (plan 80; OQ-110) — said on a row still without its verdict. */
  aiFirst: boolean;
  /** `true` only on the `RETURNED` row a resubmit actually resumes (see below). */
  canResubmit: boolean;
  /**
   * The learner's own rating of a `self` row (plan 91, 1a.3c); `null` — not rated yet, and
   * on every other status. The rating itself, not a score: nobody marked the work.
   */
  selfRating: SelfRating | null;
  /** A `self` row a model read in advisory mode (plan 91, 1.8-91): its suggestion; null otherwise. */
  advisory: { status: AdvisoryViewStatus; suggestedRating: SelfRating | null } | null;
}

export interface ListMySubmissionsResult {
  items: MySubmissionEntry[];
  nextCursor: string | null;
}

/**
 * "Мои работы": every free-form hand-in of one learner's, across every exercise, newest
 * first. A person reviews it, or a model for a learner nobody reviews (plan 79, 2.3), or —
 * when neither will — the learner closes it with their own rating (plan 96, П-15).
 *
 * The selection is the invariant, not the `status` filter: only `ROUTED_FOR_REVIEW`,
 * `RETURNED`, `SCORED` attempts a verdict actually closed and `NO_REVIEWER` ones make the list
 * at all — a machine-scored MCQ never appears here (it is scored, never `NO_REVIEWER`, and a
 * machine score is no verdict), `status=all` just stops narrowing further (plan 47 §1,
 * invariant 1 is enforced below by mapping each attempt onto
 * `MySubmissionEntry` field by field rather than forwarding the row — `submittedAnswer`
 * and `validationDetails` have nowhere to ride along on, even though the query itself
 * still reads them off the database like any other column).
 */
@QueryHandler(ListMySubmissionsQuery)
export class ListMySubmissionsHandler implements IQueryHandler<ListMySubmissionsQuery> {
  constructor(@Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository) {}

  async execute(query: ListMySubmissionsQuery): Promise<ListMySubmissionsResult> {
    // One row beyond the page, only to learn whether there is a next one.
    const rows = await this.attempts.findMySubmissionsPage(query.userId, query.status, {
      limit: query.limit + 1,
      after: query.after,
    });

    const hasMore = rows.length > query.limit;
    const page = hasMore ? rows.slice(0, query.limit) : rows;

    const [latestReturnedByExercise, aiDrafted] = await Promise.all([
      this.latestReturnedIds(query.userId, page),
      // Only rows a teacher signed can have been drafted; a model's verdict never is.
      this.attempts.findAiDraftedIds(
        page.filter((a) => a.reviewedBy === 'teacher').map((a) => a.id),
      ),
    ]);

    const items = page.map((attempt): MySubmissionEntry => {
      const status = statusOf(attempt);
      return {
        attemptId: attempt.id,
        exerciseId: attempt.exerciseId,
        templateCode: attempt.templateCode,
        targetLanguage: attempt.targetLanguage,
        exercisePath: attempt.exercisePath
          ? {
              course: attempt.exercisePath.course,
              module: attempt.exercisePath.module,
              exercise: attempt.exercisePath.exercise,
            }
          : null,
        containerId: attempt.containerId,
        unitId: attempt.exercisePath?.moduleId ?? null,
        schoolId: attempt.schoolId,
        // The selection above guarantees a submission time on every row this reaches.
        submittedAt: attempt.submittedAt as Date,
        status,
        attemptNo: attempt.revisionCount + 1,
        decision: decisionOf(attempt, aiDrafted.has(attempt.id)),
        provisional: attempt.pendingAiVerdict(),
        aiFirst: attempt.aiFirst,
        canResubmit: status === 'returned' && latestReturnedByExercise.get(attempt.exerciseId) === attempt.id,
        selfRating: status === 'self' ? attempt.selfRating : null,
        advisory: status === 'self' ? advisorySummary(attempt.aiAdvisory) : null,
      };
    });

    const last = page.at(-1);
    return {
      items,
      // Keyed off the page, not off `items`: every row on this list is kept (unlike the
      // decisions journal, which drops unsigned scores), but the convention matches the
      // rest of the module regardless.
      nextCursor:
        hasMore && last?.submittedAt
          ? encodeMySubmissionsCursor({ submittedAt: last.submittedAt, id: last.id })
          : null,
    };
  }

  /**
   * Which `RETURNED` attempt, per exercise, a resubmit actually resumes.
   *
   * `POST /exercises/:id/attempts` does not take an attempt id — it always resumes
   * whatever `findLatestReturned` answers for that exercise (44.4). An older `RETURNED`
   * row already superseded by a later attempt would offer a button that quietly resumes
   * the wrong one, so only the row that *is* the latest gets to say so. One lookup per
   * distinct exercise in the page, not per row.
   */
  private async latestReturnedIds(
    userId: string,
    page: Attempt[],
  ): Promise<Map<string, string>> {
    const exerciseIds = [...new Set(page.filter((a) => a.status === 'RETURNED').map((a) => a.exerciseId))];
    const found = await Promise.all(
      exerciseIds.map((exerciseId) => this.attempts.findLatestReturned(userId, exerciseId)),
    );

    const byExercise = new Map<string, string>();
    exerciseIds.forEach((exerciseId, i) => {
      const latest = found[i];
      if (latest) byExercise.set(exerciseId, latest.id);
    });
    return byExercise;
  }
}

/**
 * `ROUTED_FOR_REVIEW` → pending; `RETURNED` → returned; `NO_REVIEWER` → self; `SCORED` →
 * approved. The repository's selection already guarantees a `SCORED` row here carries a
 * verdict, so nothing further is checked — a machine-scored attempt never reaches this mapping.
 */
function statusOf(attempt: Attempt): MySubmissionEntryStatus {
  if (attempt.status === 'ROUTED_FOR_REVIEW') return 'pending';
  if (attempt.status === 'RETURNED') return 'returned';
  if (attempt.status === 'NO_REVIEWER') return 'self';
  return 'approved';
}

function decisionOf(attempt: Attempt, aiDrafted: boolean): MySubmissionDecision | null {
  const verdict = attempt.deliveredVerdict();
  if (verdict !== null) {
    return {
      verdict: verdict.outcome,
      by: 'teacher',
      byUserId: verdict.reviewerId,
      at: verdict.at,
      comment: verdict.comment,
      aiDrafted,
      acceptedAtTerm: false,
    };
  }
  if (attempt.reviewedBy !== 'ai') return null;
  return {
    verdict: attempt.status === 'RETURNED' ? 'returned' : 'approved',
    by: 'ai',
    byUserId: null,
    // `reviewedBy` is only `ai` with a delivery time on the attempt.
    at: attempt.reviewedAt as Date,
    // The model's summary — written to the learner, as a teacher's comment is.
    comment: attempt.reviewComment,
    aiDrafted: false,
    acceptedAtTerm: attempt.acceptedAtTerm,
  };
}

/** The row's compact form of the advisory review: the suggestion, never the remarks. */
function advisorySummary(
  advisory: Attempt['aiAdvisory'],
): { status: AdvisoryViewStatus; suggestedRating: SelfRating | null } | null {
  const view = advisoryView(advisory);
  return view === null ? null : { status: view.status, suggestedRating: view.suggestedRating };
}
