import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  CONTENT_CLIENT,
  type IContentClient,
} from '../../../../../shared/application/ports/content-client.port.js';
import { Result } from '../../../../../shared/kernel/result.js';
import {
  ATTEMPT_REPOSITORY,
  type IAttemptRepository,
} from '../../../../attempts/domain/repositories/attempt.repository.js';
import { draftRefusal } from '../../../domain/entities/attempt-ai-draft.entity.js';
import {
  ATTEMPT_AI_DRAFT_REPOSITORY,
  type IAttemptAiDraftRepository,
} from '../../../domain/repositories/attempt-ai-draft.repository.js';
import { GetReviewSubjectQuery } from './get-review-subject.query.js';
import { advisoryReads, capabilityReads, reviewSubject, type ReviewSubject } from './review-subject.js';
import { speechSubject, tasksToMark, type SpeechSubject, type SpeechSubjectTask } from './speech-subject.js';

/** Why there is nothing to review — answered as a 200, since none of these is a fault. */
export type ReviewSubjectSkip =
  /** Decided, returned or never routed: no reviewer is waiting on it. */
  | 'ATTEMPT_NOT_IN_REVIEW'
  /** No school: no teacher reads the queue it is in (part 2 of the plan). */
  | 'NO_TEACHER_REVIEW'
  /** A school's: a teacher reviews it, so no direct review (`review_direct`). */
  | 'HAS_TEACHER_REVIEW'
  /** A school's that a model answers first (plan 80): no teacher's draft (`review_draft`). */
  | 'AI_REVIEWS_FIRST'
  /** A draft is already on it — written, failed or acted on. A redelivered event stops here. */
  | 'DRAFT_EXISTS'
  /**
   * The capability does not read this template — no review prompt, a recording asked of a
   * text capability or text of the voice check — or a `short_answer` of the old form, or a
   * passage read aloud asked of `speech_review`.
   */
  | 'TEMPLATE_NOT_SUPPORTED'
  /** The exercise was deleted: there is no key to review against. */
  | 'EXERCISE_GONE'
  /** `review_advisory`, `speech_review`: the advisory record is settled already — a redelivered event stops here. */
  | 'ADVISORY_EXISTS'
  /** `review_advisory`, `speech_review`: no advisory review was asked for this attempt at hand-in. */
  | 'NO_ADVISORY_REQUESTED';

export interface ReviewSubjectResult {
  attemptId: string;
  userId: string;
  schoolId: string | null;
  exerciseId: string;
  /** The course the attempt sits in; null outside one. ai-service names its grammar atoms (plan 85, step 3b). */
  courseId: string | null;
  templateCode: string;
  skip: ReviewSubjectSkip | null;
  /** Null exactly when `skip` is set. */
  subject: ReviewSubject | SpeechSubject | null;
  /**
   * `review_advisory` only: the speech tasks of the text work to mark beside the verdict (plan 104,
   * К4). Beside the subject, not in it — the subject is also what a rehearsal reads, and a task's
   * criteria are a hint to the answer. A live answer's are its subject's own `tasks`.
   */
  speechTasks?: SpeechSubjectTask[];
}

export type GetReviewSubjectError =
  | { code: 'ATTEMPT_NOT_FOUND' }
  /** content-service could not be read right now — worth a retry, unlike a skip. */
  | { code: 'CONTENT_UNAVAILABLE' };

/**
 * What ai-service drafts a review from (plan 79, step 1.3): the learner's answer beside the
 * author's key, read through the template's model. ai-service holds no copy of any template;
 * this service already reads both halves for the teacher's screen.
 *
 * The answer key leaves this service here, so the route is internal and the only caller is
 * the one that writes the teacher a draft.
 */
@QueryHandler(GetReviewSubjectQuery)
export class GetReviewSubjectHandler implements IQueryHandler<GetReviewSubjectQuery> {
  constructor(
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    @Inject(ATTEMPT_AI_DRAFT_REPOSITORY) private readonly drafts: IAttemptAiDraftRepository,
    @Inject(CONTENT_CLIENT) private readonly content: IContentClient,
  ) {}

  async execute(query: GetReviewSubjectQuery): Promise<Result<ReviewSubjectResult, GetReviewSubjectError>> {
    const attempt = await this.attempts.findById(query.attemptId);
    if (!attempt) return Result.fail({ code: 'ATTEMPT_NOT_FOUND' });

    const base = {
      attemptId: attempt.id,
      userId: attempt.userId,
      schoolId: attempt.schoolId,
      exerciseId: attempt.exerciseId,
      courseId: attempt.containerId,
      templateCode: attempt.templateCode,
    };
    const skip = (reason: ReviewSubjectSkip) => Result.ok<ReviewSubjectResult, GetReviewSubjectError>({ ...base, skip: reason, subject: null });

    if (query.capability === 'review_advisory' || query.capability === 'speech_review') {
      // The work is closed (`NO_REVIEWER`) and stays so; what is asked is only whether the
      // advisory record still waits for its one write.
      const advisory = attempt.aiAdvisory;
      if (advisory === null) return skip('NO_ADVISORY_REQUESTED');
      if (advisory.status !== 'pending') return skip('ADVISORY_EXISTS');
      if (!advisoryReads(query.capability, attempt.templateCode)) return skip('TEMPLATE_NOT_SUPPORTED');
    } else {
      const capability = query.capability;
      const refusal = draftRefusal(attempt, capability);
      if (refusal === 'DRAFT_DECIDED') return skip('DRAFT_EXISTS');
      if (refusal !== null) return skip(refusal);
      if (await this.drafts.findByAttempt(attempt.id, capability)) return skip('DRAFT_EXISTS');

      if (!capabilityReads(capability, attempt.templateCode)) return skip('TEMPLATE_NOT_SUPPORTED');
    }

    const exercise = await this.content.getExerciseForAttempt(
      attempt.exerciseId,
      attempt.targetLanguage,
      // The teacher's copy: the key is what the answer is reviewed against.
      'PRACTICE',
    );
    if (exercise.isFail) {
      return exercise.error.statusCode === 404 ? skip('EXERCISE_GONE') : Result.fail({ code: 'CONTENT_UNAVAILABLE' });
    }

    const subject =
      query.capability === 'speech_review'
        ? speechSubject(exercise.value.exercise, attempt)
        : reviewSubject(attempt.templateCode, exercise.value.exercise, attempt);
    if (subject === null) return skip('TEMPLATE_NOT_SUPPORTED');
    return Result.ok({
      ...base,
      skip: null,
      subject,
      ...(query.capability === 'review_advisory' ? { speechTasks: tasksToMark(attempt.speechTasks) } : {}),
    });
  }
}
