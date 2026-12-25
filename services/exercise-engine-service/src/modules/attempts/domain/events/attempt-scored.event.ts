import { randomUUID } from 'node:crypto';
import type { AnswerForm, AttemptTarget, Focus, Modality, Skill, WorkContext } from '@ssz/contracts';
import type { IDomainEvent } from '../../../../shared/domain/domain-event.interface.js';
import type { AttemptTiming } from './attempt-timing.js';

// Payload matches Learning Service ExerciseAttemptedConsumer contract exactly.
// Published as routing key: exercise.attempt.completed
export interface AttemptScoredPayload extends AttemptTiming {
  userId: string;
  exerciseId: string;
  score: number;
  timeSpentSeconds: number;
  completed: true;
  // PRACTICED_BY atoms snapshotted from Content Service at attempt start (plan 21 §3
  // fan-out) — lets the consumer rate the related VOCABULARY_WORD SRS cards without
  // a cross-service call in the hot path.
  practicedAtoms: Array<{ atomType: string; atomId: string }>;
  // How the answer was produced, as opposed to whether it was right. Present only
  // for templates that can say — today, word_bank_gap_fill. See @ssz/contracts.
  answerForm?: AnswerForm;
  // What the attempt exercised, snapshotted at its start (plan 55 §3.6) — the channel
  // and the subject, carried as values so that moving the exercise later cannot rewrite
  // what an attempt already made. Empty for attempts started before the axes existed.
  skills: Skill[];
  focus: Focus[];
  // The course the work belongs to, from the same start-of-attempt snapshot as the axes.
  // The mastery profile is kept per course as well as overall — "weak at grammar here" is
  // the only version of that sentence a teacher can act on.
  containerId: string | null;
  // Where the work was done and for whom (plan 57 §7). Decided when the attempt
  // started, forwarded rather than re-derived: by the time analytics sees this, the
  // lesson is over and the assignment may be gone. `workContext` is null only for
  // attempts opened before the field existed — absent is not self_study.
  workContext: WorkContext | null;
  groupId: string | null;
  lessonId: string | null;
  // Calibration context for the SRS evidence scale (plan 36 §A.1). The consumer
  // records these next to the rating it derives, so the scale can later be judged
  // against what it actually did rather than against what it was meant to do.
  templateCode: string;
  passed: boolean;
  // Per-gap verdicts, for templates graded gap by gap (plan 36 §C.1) — what lets the
  // scheduler hold a card per gap instead of one per exercise. Absent for the rest.
  // `score` — how well the gap went, where the template knows more than right or wrong (plan 86,
  // step 13.5: a pronunciation session's sound, GOOD / HARD / AGAIN as 90 / 70 / 0).
  gapResults?: Array<{ gapKey: string; correct: boolean; score?: number; targets?: AttemptTarget[] }>;
  // What the exercise as a whole was about (plan 63 §2 D) — the addresses of the item
  // whose key is null, which is all a template that grades as one can carry. Absent
  // where nobody addressed it, which is most of the catalogue.
  targets?: AttemptTarget[];
  // How the learner had to produce the answer (plan 63 §2 E). Snapshotted with the axes;
  // 'unknown' for attempts started before it existed and for templates nobody has judged.
  modality: Modality;
  /**
   * The task was a disposable probe (plan 63 phase 9).
   *
   * The consumer keeps the evidence about the atoms and writes nothing keyed by the
   * exercise: the id names a row that is meant to be gone tomorrow.
   */
  ephemeral: boolean;
  /**
   * The delivery handed part of the answer over (plan 66, Q2-B) — a `sort_into_buckets`
   * board with its counter on or most items in one bucket, and its like in later types: the
   * highlight count, the dictation word count, the first letter of an `inflection_table` key
   * (plan 69, Q3-A). Read off the document by the engine. Absent everywhere else, which consumers read as «not lowered».
   */
  evidenceLowered?: boolean;
  /**
   * A model approved the work of a learner nobody reviews (plan 79 §2.1). Both set together
   * and only then: a teacher's approval is read as a machine score is, a model's is not.
   */
  reviewOutcome?: 'approved';
  reviewedBy?: 'ai';
  /**
   * A teacher's verdict replacing the model's that counted at the school's term (plan 80,
   * step 4b): progress follows it, memory does not hear it again. See `@ssz/contracts`.
   */
  revisesVerdict?: true;
  /**
   * The learner rated work nobody reviews themselves (plan 91, step 1a.3c): memory hears it,
   * progress does not, and rule cards take a softer rating. See `@ssz/contracts`.
   */
  selfRated?: true;
  /**
   * With `selfRated`: a model reviewed the work in advisory mode (plan 91, 1.8-91) and
   * suggested this rating before the learner chose theirs. See `@ssz/contracts`.
   */
  aiSuggestion?: {
    rating: 'GOOD' | 'HARD' | 'AGAIN';
    agreed: boolean;
    modelId: string | null;
    promptVersion: string | null;
  };
  /** With `selfRated`: an advisory review was asked for at hand-in, whatever came of it (step 5). */
  advisoryRequested?: true;
  /**
   * The learner saw a model's remarks («Проверить») before handing in (plan 91, 1.8-95): memory
   * holds a success at HARD whoever judged it. See `@ssz/contracts`.
   */
  assisted?: true;
}

export class AttemptScoredEvent implements IDomainEvent {
  readonly eventId = randomUUID();
  readonly eventType = 'exercise.attempt.completed';
  readonly occurredAt = new Date();
  readonly payload: AttemptScoredPayload & { attemptId: string };

  constructor(
    readonly aggregateId: string,
    payload: AttemptScoredPayload,
  ) {
    this.payload = { attemptId: aggregateId, ...payload };
  }
}
