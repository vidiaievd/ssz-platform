import type { WorkContext } from '../exercise-engine/index.js';
import type { BaseEvent } from '../base.js';
import type { AnswerForm, Focus, Modality, Skill } from '../exercise-engine/index.js';

// ─── Event type constants ─────────────────────────────────────────────────────

export const LEARNING_EVENT_TYPES = {
  ASSIGNMENT_CREATED: 'learning.assignment.created',
  ASSIGNMENT_COMPLETED: 'learning.assignment.completed',
  ASSIGNMENT_CANCELLED: 'learning.assignment.cancelled',
  ASSIGNMENT_OVERDUE: 'learning.assignment.overdue',
  ASSIGNMENT_DUE_DATE_UPDATED: 'learning.assignment.due_date_updated',
  ENROLLMENT_CREATED: 'learning.enrollment.created',
  ENROLLMENT_COMPLETED: 'learning.enrollment.completed',
  ENROLLMENT_UNENROLLED: 'learning.enrollment.unenrolled',
  PROGRESS_COMPLETED: 'learning.progress.completed',
  PROGRESS_UPDATED: 'learning.progress.updated',
  VOCABULARY_LOOKED_UP: 'learning.vocabulary.looked_up',
  ATTEMPT_RATED: 'learning.attempt.rated',
  SRS_LIMIT_REFUSED: 'learning.srs.limit_refused',
} as const;

// ─── Assignment payload interfaces ────────────────────────────────────────────

export interface AssignmentCreatedPayload {
  assignmentId: string;
  assignerId: string;
  assigneeId: string;
  schoolId: string | null;
  /** Set when the assignment came from a group assignment; absent on older events. */
  groupId?: string | null;
  contentType: string;
  contentId: string;
  dueAt: string | null;
  /**
   * Additive (VoxOrd mobile redesign 06, step 6b) — what was assigned, as content-service
   * called it at creation, so the learner's notification can name it. `null` when the
   * title could not be read; absent on older events.
   */
  contentTitle?: string | null;
}

export interface AssignmentCompletedPayload {
  assignmentId: string;
  assignerId: string;
  assigneeId: string;
}

export interface AssignmentCancelledPayload {
  assignmentId: string;
  assignerId: string;
  assigneeId: string;
  reason: string | null;
}

export interface AssignmentOverduePayload {
  assignmentId: string;
  assignerId: string;
  assigneeId: string;
  dueAt: string;
}

export interface AssignmentDueDateUpdatedPayload {
  assignmentId: string;
  previousDueAt: string | null;
  newDueAt: string | null;
}

// ─── Enrollment payload interfaces ───────────────────────────────────────────

export interface EnrollmentCreatedPayload {
  enrollmentId: string;
  userId: string;
  containerId: string;
  schoolId: string | null;
}

export interface EnrollmentCompletedPayload {
  enrollmentId: string;
  userId: string;
  containerId: string;
  schoolId: string | null;
  completedAt: string;
}

export interface EnrollmentUnenrolledPayload {
  enrollmentId: string;
  userId: string;
  containerId: string;
  reason: string | null;
}

// ─── Progress payload interfaces ──────────────────────────────────────────────

export interface ProgressCompletedPayload {
  userId: string;
  contentType: string;
  contentId: string;
  completedAt: string;
  score: number | null;
}

export interface ProgressUpdatedPayload {
  userId: string;
  contentType: string;
  contentId: string;
  status: string;
  attemptsCount: number;
  score: number | null;
}

// ─── Vocabulary payload interfaces ───────────────────────────────────────────

/**
 * A learner opened the word card for a glossed word while reading (web spec 18).
 * Reported by the reader in batches and published per lookup; nothing in the
 * platform's state changes, so this is a record of behaviour, not of a write.
 */
export interface VocabularyLookedUpPayload {
  userId: string;
  lessonId: string;
  /** Glossing differs per variant, so the variant is part of the observation. */
  lessonVariantId: string;
  vocabularyItemId: string;
  /** `preview` is a hover hint, `full` is the card the learner asked for. */
  level: 'preview' | 'full';
  /**
   * The learner's SRS state for the word at the moment of the lookup, or null
   * when they have no card for it. Separates "opened a new word" from "opened a
   * word they were supposed to know". Resolved by learning-service, never by
   * the client.
   */
  srsState: 'NEW' | 'LEARNING' | 'REVIEW' | 'RELEARNING' | 'SUSPENDED' | null;
  /** When the learner opened the card — the envelope carries the publish time. */
  occurredAt: string;
}

// ─── SRS calibration payload interfaces ──────────────────────────────────────

/**
 * One attempt, as it reached spaced repetition (plan 36 §A.1).
 *
 * Published by learning-service after it has turned a scored attempt into an FSRS
 * rating, because that is the only place where both halves are known: the answer's
 * form comes from the exercise engine, the rating and the card's history do not
 * exist until the consumer has run.
 *
 * It exists to be measured against. The ceilings plan 36 puts on ratings are a
 * judgement, and the only way to tell "the scale works" from "the scale broke the
 * schedule" is to have recorded the same fields before the ceilings were switched
 * on. So `ratingApplied` ships from the start, clamped or not.
 *
 * Deliberately absent: the learner's answer. Right or wrong is enough to calibrate,
 * and storing the text would accumulate personal data for no purpose.
 */
export interface AttemptRatedPayload {
  userId: string;
  exerciseId: string;
  /** Null on events published before the exercise engine reported it. */
  templateCode: string | null;
  /** How the answer was produced. Null for the templates that cannot say. */
  answerForm: AnswerForm | null;
  score: number;
  /** Cleared the passing threshold. Null when the publisher did not report it. */
  passed: boolean | null;
  /** 1 for the first attempt on this card, counting from the card's rep count. */
  attemptOrdinal: number;
  /** Null on the first review — there is no previous one to measure from. */
  daysSinceLastReview: number | null;
  /**
   * Where the gap sat in its block, for the decay in §B.3: with a consumed bank of
   * N words over N gaps, the last gap is a certainty rather than a recollection.
   * Both null until cards are per-gap (§C.1) — before that there is no position to
   * report, since one card stands for the whole exercise.
   */
  gapPosition: number | null;
  gapCount: number | null;
  /** The rating that actually reached FSRS, after any clamping. */
  ratingApplied: 'AGAIN' | 'HARD' | 'GOOD' | 'EASY';
  /**
   * What the attempt exercised (plan 55 §3.6), forwarded from the engine's event.
   *
   * `null` — not an empty array — for everything published before the axes existed, and
   * for a publisher that does not report them. The mastery profile groups on these, and
   * a row that cannot say which cell it belongs to must be left out of every cell rather
   * than counted into a default one.
   */
  skills: Skill[] | null;
  focus: Focus[] | null;
  /** The course this was attempted in, forwarded from the engine. Null outside a course. */
  containerId: string | null;
  /**
   * How long the attempt took in total, forwarded unchanged.
   *
   * Divided by the number of items downstream rather than here: what an "item" is depends
   * on how the attempt was graded, and that is the projection's business. Null when the
   * publisher did not report it.
   */
  timeSpentSeconds: number | null;
  /**
   * FSRS stability of the card *after* this review, in days.
   *
   * Known only here — the engine has no cards and analytics has no scheduler — and until
   * now thrown away. Without it "forgets quickly" cannot be told apart from "does not
   * know": both look like a run of poor ratings, and only the stability the schedule
   * settled on says which one it was (plan 55 §3.9).
   *
   * `null` when the publisher did not report it.
   */
  stabilityAfter: number | null;
  /**
   * Where the work was done, forwarded unchanged from the engine (plan 57 §7).
   *
   * The profile answers different questions of classwork and homework — a learner who
   * scores well in the room and poorly at home is telling you something a combined
   * number hides — so the distinction has to survive as far as the evidence table.
   * Null for events published before the field existed.
   */
  workContext: WorkContext | null;
  /** The learner's group at attempt start, forwarded from the engine. Null outside a group. */
  groupId: string | null;
  /** The scheduled lesson the work was done in, when one was named. */
  lessonId: string | null;
  /**
   * Forwarded from the engine (plan 66, Q2-B): the delivery handed part of the answer over,
   * and the rating above was clamped one step lower for it. Analytics weighs the attempt by
   * the same rule. Absent or null on every event before it — read as «not lowered».
   */
  evidenceLowered?: boolean | null;
  /**
   * Forwarded from the engine (plan 79 §2.1): `ai` when the rating above came from a model's
   * verdict and was clamped for it. Analytics weighs the attempt by the same rule. Absent or
   * null on every event before it, and on a teacher's or the machine's verdict.
   */
  reviewedBy?: 'teacher' | 'ai' | null;
  /**
   * Forwarded from the engine (plan 91, step 1a.3c): the rating above is the learner's own,
   * given on free-form work nobody reviews. Absent on everything else.
   */
  selfRated?: boolean;
  /**
   * Which kind of card was rated — `EXERCISE`, `EXERCISE_GAP`, `VOCABULARY_WORD`, and
   * from plan 63 phase 5 `GRAMMAR_ATOM`.
   *
   * Needed the moment atoms are rated as well as exercises: without it a consumer cannot
   * tell "the learner answered this exercise" from "this word came back to them", and a
   * table counting attempts would count both. `null` for publishers that predate it —
   * every such event is an exercise or gap rating, since nothing else was published.
   */
  contentType: string | null;
  /**
   * How the learner had to produce the answer (plan 63 §2 E), forwarded from the engine.
   *
   * `null` for everything published before the axis existed. Kept beside the rating
   * because the pair is the whole question the axis exists to answer: a learner at 90 %
   * on recognition and 30 % on recall is not uneven, they are at recognition.
   */
  modality: Modality | null;
  /**
   * Which piece of the exercise was rated — the template's own key for it (plan 63 §2 D).
   *
   * Set for a card that stands for one gap, `null` for one standing for the whole
   * exercise or for an atom. The same string the engine puts in `gapResults`, so the two
   * can be joined without either side knowing how the other spells a gap.
   */
  itemKey: string | null;
  /**
   * What this rating is evidence *about* — plan 63 §2 A.
   *
   * `null` where nobody addressed it, which is most of the catalogue; an empty array
   * never travels, for the same reason `skills` is nullable. One rating can be evidence
   * about several atoms at once — a gap testing an ending also needed the word — and
   * they carry different weight, which is what `role` is for.
   */
  targets: RatedTarget[] | null;
  /**
   * When the rated work was done, ISO 8601 (VoxOrd offline plan, B4) — the attempt's
   * `attemptedAt`, which for an attempt replayed from a phone's offline journal is days
   * before this event was published. Absent on records published before it existed; a
   * consumer falls back to the envelope's `occurredAt`.
   */
  attemptedAt?: string;
  /** The attempt was worked offline and replayed. Absent means not. */
  recordedOffline?: boolean;
}

/**
 * One atom a rating is evidence about.
 *
 * `role` is nullable here and not in `AttemptTarget`: an address written by an author
 * says focus or context, while an atom that reached the rating through the practised-atom
 * fan-out has no role at all — nobody said what it was doing in the exercise. Defaulting
 * that to `focus` would turn "unknown" into the strongest kind of evidence there is.
 */
export interface RatedTarget {
  atomType: string;
  atomId: string;
  role: 'focus' | 'context' | null;
  /** The course's own atom behind a catalogue key in `atomId` — see `AttemptTarget`. */
  courseAtomId?: string;
}

/**
 * A daily SRS cap turned something down (plan 37 §A.1).
 *
 * The two caps — new cards and reviews — are the only decisions the scheduler makes
 * that leave no trace anywhere: `learning.attempt.rated` is written once a rating has
 * reached FSRS, so the refused cases are precisely the ones missing from it. Without
 * this event "is 20 the right number" cannot be answered at all, only argued about.
 *
 * Purely quantitative: how often, to whom, and which of the two caps. What the
 * material was is not asked, so `contentType` is the kind of card, not its content.
 */
export interface SrsLimitRefusedPayload {
  userId: string;
  /** Which cap refused: the new-card intake or the daily review budget. */
  kind: 'new' | 'review';
  /** Card kind the refusal fell on — EXERCISE | EXERCISE_GAP | VOCABULARY_WORD. */
  contentType: string;
  /**
   * Which of the two daily budgets refused — 'lexis' | 'grammar' (plan 63 phase 6).
   *
   * Optional because every refusal already in the queue predates the split, and those
   * were all charged to what is now the lexical budget.
   */
  track?: string;
  /** When the refusal happened, as the scheduler saw the day. */
  occurredAt: string;
}

// ─── Typed event interfaces ───────────────────────────────────────────────────

export type AssignmentCreatedEvent = BaseEvent<AssignmentCreatedPayload>;
export type AssignmentCompletedEvent = BaseEvent<AssignmentCompletedPayload>;
export type AssignmentCancelledEvent = BaseEvent<AssignmentCancelledPayload>;
export type AssignmentOverdueEvent = BaseEvent<AssignmentOverduePayload>;
export type AssignmentDueDateUpdatedEvent = BaseEvent<AssignmentDueDateUpdatedPayload>;

export type EnrollmentCreatedEvent = BaseEvent<EnrollmentCreatedPayload>;
export type EnrollmentCompletedEvent = BaseEvent<EnrollmentCompletedPayload>;
export type EnrollmentUnenrolledEvent = BaseEvent<EnrollmentUnenrolledPayload>;

export type ProgressCompletedEvent = BaseEvent<ProgressCompletedPayload>;
export type ProgressUpdatedEvent = BaseEvent<ProgressUpdatedPayload>;


export type VocabularyLookedUpEvent = BaseEvent<VocabularyLookedUpPayload>;

export type AttemptRatedEvent = BaseEvent<AttemptRatedPayload>;
export type SrsLimitRefusedEvent = BaseEvent<SrsLimitRefusedPayload>;
