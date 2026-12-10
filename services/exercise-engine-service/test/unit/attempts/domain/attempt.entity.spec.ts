import { Attempt } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';
import { AttemptStartedEvent } from '../../../../src/modules/attempts/domain/events/attempt-started.event.js';
import { AttemptScoredEvent } from '../../../../src/modules/attempts/domain/events/attempt-scored.event.js';
import { AttemptCompletedUnscoredEvent } from '../../../../src/modules/attempts/domain/events/attempt-completed-unscored.event.js';
import { AttemptPassedOnRecheckEvent } from '../../../../src/modules/attempts/domain/events/attempt-passed-on-recheck.event.js';
import { AttemptRoutedForReviewEvent } from '../../../../src/modules/attempts/domain/events/attempt-routed-for-review.event.js';
import {
  AttemptAlreadySubmittedError,
  InvalidAttemptTransitionError,
  InvalidScoreError,
  ReviewCommentRequiredError,
} from '../../../../src/modules/attempts/domain/exceptions/attempt.errors.js';
import type { AttemptReviewAiPolicy } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';
import { AttemptMapper } from '../../../../src/modules/attempts/infrastructure/persistence/attempt.mapper.js';

const makeAttempt = () =>
  Attempt.create({
    userId: 'user-1',
    exerciseId: 'ex-1',
    templateCode: 'multiple_choice',
    targetLanguage: 'no',
    difficultyLevel: 'B1',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    axes: { skills: [], focus: [] },
  });

// Plan 55 §3.6 — the axes are snapshotted at the start and travel with the attempt.
// Both endings are covered because the free-form one is the evidence the mastery profile
// most wants: it is the only path a written or spoken attempt takes.
describe('Attempt axes', () => {
  const withAxes = () =>
    Attempt.create({
      userId: 'user-1',
      exerciseId: 'ex-1',
      templateCode: 'writing_task',
      targetLanguage: 'no',
      difficultyLevel: 'B1',
      checkMode: 'PRACTICE',
      practicedAtoms: [],
      axes: { skills: ['written'], focus: ['grammar'] },
    });

  it('reports the axes on a scored attempt', () => {
    const attempt = withAxes();
    attempt.submit({}, 'h');
    attempt.clearDomainEvents();
    attempt.score(90, true, null, null);

    const ev = attempt.getDomainEvents().find((e) => e instanceof AttemptScoredEvent) as
      | AttemptScoredEvent
      | undefined;
    expect(ev?.payload.skills).toEqual(['written']);
    expect(ev?.payload.focus).toEqual(['grammar']);
  });

  it('reports them on an attempt that went for human review instead', () => {
    const attempt = withAxes();
    attempt.submit({}, 'h');
    attempt.clearDomainEvents();
    attempt.routeForReview();

    const ev = attempt
      .getDomainEvents()
      .find((e) => e instanceof AttemptCompletedUnscoredEvent) as
      | AttemptCompletedUnscoredEvent
      | undefined;
    expect(ev?.payload.skills).toEqual(['written']);
    expect(ev?.payload.focus).toEqual(['grammar']);
  });
});

describe('Attempt entity', () => {
  describe('create()', () => {
    it('creates an IN_PROGRESS attempt', () => {
      const attempt = makeAttempt();
      expect(attempt.status).toBe('IN_PROGRESS');
      expect(attempt.userId).toBe('user-1');
      expect(attempt.exerciseId).toBe('ex-1');
      expect(attempt.scoreValue).toBeNull();
      expect(attempt.timeSpentSeconds).toBe(0);
    });

    it('raises AttemptStartedEvent', () => {
      const attempt = makeAttempt();
      const events = attempt.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(AttemptStartedEvent);
      const ev = events[0] as AttemptStartedEvent;
      expect(ev.payload.userId).toBe('user-1');
      expect(ev.payload.exerciseId).toBe('ex-1');
      expect(ev.payload.assignmentId).toBeNull();
      expect(ev.payload.ephemeral).toBe(false);
    });

    it('says on the event when the attempt is on a disposable probe (plan 90, Q18)', () => {
      const attempt = Attempt.create({
        userId: 'u',
        exerciseId: 'e',
        templateCode: 'fill_in_blank',
        targetLanguage: 'de',
        difficultyLevel: 'A1',
        checkMode: 'PRACTICE',
        practicedAtoms: [],
        axes: { skills: [], focus: [] },
        ephemeral: true,
      });
      const ev = attempt.getDomainEvents()[0] as AttemptStartedEvent;
      expect(ev.payload.ephemeral).toBe(true);
    });

    it('includes assignmentId when provided', () => {
      const attempt = Attempt.create({
        userId: 'u',
        exerciseId: 'e',
        templateCode: 'fill_in_blank',
        targetLanguage: 'de',
        difficultyLevel: 'A1',
        checkMode: 'PRACTICE',
        practicedAtoms: [],
        axes: { skills: [], focus: [] },
        assignmentId: 'assign-99',
      });
      const ev = attempt.getDomainEvents()[0] as AttemptStartedEvent;
      expect(ev.payload.assignmentId).toBe('assign-99');
    });
  });

  describe('submit()', () => {
    it('transitions IN_PROGRESS → SUBMITTED', () => {
      const attempt = makeAttempt();
      const result = attempt.submit({ answer: 'A' }, 'hash123');
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('SUBMITTED');
      expect(attempt.submittedAnswer).toEqual({ answer: 'A' });
      expect(attempt.answerHash).toBe('hash123');
      expect(attempt.submittedAt).toBeInstanceOf(Date);
    });

    it('fails when already SUBMITTED', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h1');
      const result = attempt.submit({}, 'h2');
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(AttemptAlreadySubmittedError);
    });

    it('fails when ABANDONED', () => {
      const attempt = makeAttempt();
      attempt.abandon();
      const result = attempt.submit({}, 'hash');
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('fails when already SCORED', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.score(80, true, null, null);
      const result = attempt.submit({}, 'h2');
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });
  });

  describe('score()', () => {
    it('transitions SUBMITTED → SCORED', () => {
      const attempt = makeAttempt();
      attempt.submit({ answer: 'B' }, 'h');
      const result = attempt.score(75, true, { details: true }, { text: 'Good' });
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('SCORED');
      expect(attempt.scoreValue).toBe(75);
      expect(attempt.passed).toBe(true);
      expect(attempt.validationDetails).toEqual({ details: true });
      expect(attempt.feedback).toEqual({ text: 'Good' });
      expect(attempt.scoredAt).toBeInstanceOf(Date);
    });

    it('raises AttemptScoredEvent with correct payload', () => {
      const attempt = makeAttempt();
      attempt.addTimeSpent(30);
      attempt.submit({}, 'h');
      attempt.clearDomainEvents();
      attempt.score(60, false, null, null);
      const events = attempt.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(AttemptScoredEvent);
      const ev = events[0] as AttemptScoredEvent;
      expect(ev.eventType).toBe('exercise.attempt.completed');
      expect(ev.payload.userId).toBe('user-1');
      expect(ev.payload.score).toBe(60);
      expect(ev.payload.timeSpentSeconds).toBe(30);
      expect(ev.payload.completed).toBe(true);
    });

    it('fails when not SUBMITTED', () => {
      const attempt = makeAttempt();
      const result = attempt.score(50, true, null, null);
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('fails with score < 0', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      const result = attempt.score(-1, false, null, null);
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidScoreError);
    });

    it('fails with score > 100', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      const result = attempt.score(101, true, null, null);
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidScoreError);
    });

    it('accepts boundary scores 0 and 100', () => {
      const a1 = makeAttempt();
      a1.submit({}, 'h');
      expect(a1.score(0, false, null, null).isOk).toBe(true);

      const a2 = makeAttempt();
      a2.submit({}, 'h');
      expect(a2.score(100, true, null, null).isOk).toBe(true);
    });
  });

  describe('reopenForRecheck()', () => {
    const scored = () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.score(40, false, null, null);
      attempt.clearDomainEvents();
      return attempt;
    };

    it('puts a scored practice attempt back in progress and counts the re-check', () => {
      const attempt = scored();
      const result = attempt.reopenForRecheck();
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('IN_PROGRESS');
      expect(attempt.recheckCount).toBe(1);
      // The resubmission counter is a different thing and stays put.
      expect(attempt.revisionCount).toBe(0);
      expect(attempt.submit({}, 'h2').isOk).toBe(true);
    });

    it('scores a re-check without raising a second AttemptScoredEvent', () => {
      const attempt = scored();
      attempt.reopenForRecheck();
      attempt.submit({}, 'h2');
      attempt.clearDomainEvents();

      expect(attempt.score(100, true, null, null).isOk).toBe(true);
      expect(attempt.scoreValue).toBe(100);
      // Progress and the SRS heard about the first check. A correction is the
      // learner reading the feedback, not fresh evidence that they knew the word.
      expect(attempt.getDomainEvents().some((e) => e instanceof AttemptScoredEvent)).toBe(false);
    });

    // Plan 91, 1.8-70 (OQ-135 (а)): the work is done, and the course has to hear it.
    it('announces a re-check that passed as done, with no score and nothing for memory', () => {
      const attempt = scored();
      attempt.reopenForRecheck();
      attempt.submit({}, 'h2');
      attempt.clearDomainEvents();

      attempt.score(100, true, null, null, undefined, [{ gapKey: 'g1', correct: true }]);

      const events = attempt.getDomainEvents();
      expect(events).toHaveLength(1);
      const ev = events[0] as AttemptPassedOnRecheckEvent;
      expect(ev).toBeInstanceOf(AttemptPassedOnRecheckEvent);
      expect(ev.eventType).toBe('exercise.attempt.completed');
      expect(ev.payload).toMatchObject({
        userId: 'user-1',
        exerciseId: 'ex-1',
        score: null,
        completed: true,
        passed: true,
        passedOnRecheck: true,
        templateCode: 'multiple_choice',
        ephemeral: false,
      });
      expect(ev.payload).not.toHaveProperty('gapResults');
      expect(ev.payload).not.toHaveProperty('practicedAtoms');
      expect(ev.payload).not.toHaveProperty('targets');
    });

    it('says nothing on a re-check after a check that already passed', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.score(80, true, null, null);
      attempt.reopenForRecheck();
      attempt.submit({}, 'h2');
      attempt.clearDomainEvents();

      attempt.score(100, true, null, null);
      expect(attempt.getDomainEvents()).toHaveLength(0);
    });

    it('says nothing about a re-check that still did not pass', () => {
      const attempt = scored();
      attempt.reopenForRecheck();
      attempt.submit({}, 'h2');
      attempt.clearDomainEvents();

      attempt.score(60, false, null, null);
      expect(attempt.getDomainEvents()).toHaveLength(0);
    });

    it('still reports a resubmission after a RETURNED verdict as fresh evidence', () => {
      const attempt = makeAttempt();
      // What start-attempt writes for the second go at a returned exercise: a
      // different attempt entirely, not a re-check of the scored one.
      attempt.snapshotReviewContext({
        schoolId: null,
        containerId: null,
        groupId: null,
        exercisePath: null,
        previousAttemptId: 'attempt-1',
        revisionCount: 1,
      });
      attempt.submit({}, 'h');
      attempt.clearDomainEvents();

      expect(attempt.score(80, true, null, null).isOk).toBe(true);
      expect(attempt.getDomainEvents()).toHaveLength(1);
    });

    it('refuses once the answers were revealed', () => {
      const attempt = scored();
      attempt.revealAnswers();
      const result = attempt.reopenForRecheck();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('refuses on a graded attempt — that is one shot at a teacher', () => {
      const attempt = Attempt.create({
        userId: 'user-1',
        exerciseId: 'ex-1',
        templateCode: 'word_bank_gap_fill',
        targetLanguage: 'no',
        difficultyLevel: 'B1',
        checkMode: 'GRADED',
        practicedAtoms: [],
        axes: { skills: [], focus: [] },
      });
      attempt.submit({}, 'h');
      attempt.score(40, false, null, null);

      const result = attempt.reopenForRecheck();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('refuses when the attempt was never scored', () => {
      const attempt = makeAttempt();
      const result = attempt.reopenForRecheck();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    // The budget arrived with `multiple_choice_group` (plan 54 §3.3), whose `retry`
    // setting is 1, 2 or 99 checks of the whole table. `word_bank_gap_fill` passes
    // nothing and keeps the unlimited behaviour this method was written with.
    it('spends a budget of two on exactly one re-check', () => {
      const attempt = scored();

      expect(attempt.reopenForRecheck(2).isOk).toBe(true);
      attempt.submit({}, 'h2');
      attempt.score(60, false, null, null);

      const second = attempt.reopenForRecheck(2);
      expect(second.isFail).toBe(true);
      expect(second.error).toBeInstanceOf(InvalidAttemptTransitionError);
      // Refused rather than half-applied: the attempt is still the scored one.
      expect(attempt.status).toBe('SCORED');
      expect(attempt.recheckCount).toBe(1);
    });

    it('refuses the first re-check under a budget of one', () => {
      const attempt = scored();

      const result = attempt.reopenForRecheck(1);
      expect(result.isFail).toBe(true);
      expect(attempt.recheckCount).toBe(0);
    });

    it('stays unlimited when no budget is given', () => {
      const attempt = scored();
      for (let i = 0; i < 5; i += 1) {
        expect(attempt.reopenForRecheck().isOk).toBe(true);
        attempt.submit({}, `h${i}`);
        attempt.score(60, false, null, null);
      }
      expect(attempt.recheckCount).toBe(5);
    });
  });

  describe('routeForReview()', () => {
    it('transitions SUBMITTED → ROUTED_FOR_REVIEW', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      const result = attempt.routeForReview();
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('ROUTED_FOR_REVIEW');
    });

    it('tells progress the attempt finished unscored', () => {
      const attempt = makeAttempt();
      attempt.addTimeSpent(15);
      attempt.submit({}, 'h');
      attempt.clearDomainEvents();
      attempt.routeForReview();

      const ev = attempt
        .getDomainEvents()
        .find((e) => e instanceof AttemptCompletedUnscoredEvent) as AttemptCompletedUnscoredEvent;
      expect(ev).toBeDefined();
      expect(ev.eventType).toBe('exercise.attempt.completed');
      expect(ev.payload.score).toBeNull();
      expect(ev.payload.completed).toBe(false);
      expect(ev.payload.timeSpentSeconds).toBe(15);
      expect(ev.payload.noReviewer).toBe(false);
    });

    it('announces the submission separately, with the context review needs', () => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId: 'school-1',
        containerId: 'course-1',
        groupId: 'group-1',
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });
      attempt.submit({}, 'h');
      attempt.clearDomainEvents();
      attempt.routeForReview();

      const ev = attempt
        .getDomainEvents()
        .find((e) => e instanceof AttemptRoutedForReviewEvent) as AttemptRoutedForReviewEvent;
      expect(ev).toBeDefined();
      expect(ev.eventType).toBe('exercise.attempt.routed_for_review');
      expect(ev.payload).toMatchObject({
        attemptId: attempt.id,
        schoolId: 'school-1',
        containerId: 'course-1',
        groupId: 'group-1',
      });
      expect(ev.payload.submittedAt).toBe(attempt.submittedAt?.toISOString());
      expect(ev.payload.reviewAiMode).toBeNull();
    });

    // Plan 80, step 3a.
    it('keeps the school’s review policy and says a model answers first', () => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId: 'school-1',
        containerId: 'course-1',
        groupId: 'group-1',
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });
      attempt.submit({}, 'h');
      attempt.clearDomainEvents();
      const policy = { mode: 'ai_then_teacher' as const, autoAcceptAt: new Date(), teacherDrawn: false };
      expect(attempt.routeForReview(undefined, null, policy).isOk).toBe(true);

      expect(attempt.reviewAiPolicy).toEqual(policy);
      const ev = attempt
        .getDomainEvents()
        .find((e) => e instanceof AttemptRoutedForReviewEvent) as AttemptRoutedForReviewEvent;
      expect(ev.payload.reviewAiMode).toBe('ai_then_teacher');
    });

    it('refuses a school’s review policy on work without a school', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      const policy = { mode: 'ai_then_teacher' as const, autoAcceptAt: null, teacherDrawn: false };

      expect(attempt.routeForReview(undefined, null, policy).isFail).toBe(true);
      expect(attempt.status).toBe('SUBMITTED');
    });

    it('writes down the machine tally as a hint for the queue', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.routeForReview({ autoPassedItems: 4, totalItems: 5 });

      expect(attempt.autoPassedItems).toBe(4);
      expect(attempt.totalItems).toBe(5);
    });

    it('only fills blanks when review context is backfilled later', () => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId: 'school-1',
        containerId: null,
        groupId: null,
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });

      attempt.backfillReviewContext({
        schoolId: 'school-2',
        containerId: 'course-1',
        groupId: 'group-1',
      });

      // The school was snapshotted when the learner started; where they are now
      // does not rewrite where they were.
      expect(attempt.schoolId).toBe('school-1');
      expect(attempt.containerId).toBe('course-1');
      expect(attempt.groupId).toBe('group-1');
    });

    it('fails when not SUBMITTED', () => {
      const attempt = makeAttempt();
      const result = attempt.routeForReview();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('fails when already SCORED', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.score(80, true, null, null);
      const result = attempt.routeForReview();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });
  });

  // Plan 79, step 2.1c — work with no school and no model the learner may ask.
  describe('closeWithoutReviewer()', () => {
    it('transitions SUBMITTED → NO_REVIEWER, with the tally', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      const result = attempt.closeWithoutReviewer({ autoPassedItems: 1, totalItems: 3 });
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('NO_REVIEWER');
      expect(attempt.autoPassedItems).toBe(1);
      expect(attempt.totalItems).toBe(3);
      expect(attempt.scoreValue).toBeNull();
    });

    it('counts as handed in, and announces nothing to a queue', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.clearDomainEvents();
      attempt.closeWithoutReviewer();

      const events = attempt.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(AttemptCompletedUnscoredEvent);
      expect((events[0] as AttemptCompletedUnscoredEvent).payload).toMatchObject({
        completed: false,
        score: null,
        noReviewer: true,
      });
    });

    it('names the template, so learning knows how the work is graded (1.8-68)', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.clearDomainEvents();
      attempt.closeWithoutReviewer();

      const payload = (attempt.getDomainEvents()[0] as AttemptCompletedUnscoredEvent).payload;
      expect(typeof payload.templateCode).toBe('string');
      expect(payload.templateCode.length).toBeGreaterThan(0);
    });

    it('fails when not SUBMITTED', () => {
      const attempt = makeAttempt();
      const result = attempt.closeWithoutReviewer();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('is final: neither a verdict nor an abandon moves it', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.closeWithoutReviewer();

      expect(attempt.abandon().isFail).toBe(true);
      expect(attempt.routeForReview().isFail).toBe(true);
      expect(
        attempt.reviewByAi({ outcome: 'approved', decisions: [], comment: null, score: 100 }).isFail,
      ).toBe(true);
      expect(attempt.status).toBe('NO_REVIEWER');
    });
  });

  // Plan 79, step 2.2a — routed to a model that cannot read the work after all.
  describe('giveUpReview()', () => {
    const routedTo = (schoolId: string | null) => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId,
        containerId: null,
        groupId: null,
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });
      attempt.submit({}, 'h');
      attempt.routeForReview({ autoPassedItems: 1, totalItems: 3 });
      attempt.clearDomainEvents();
      return attempt;
    };

    it('transitions ROUTED_FOR_REVIEW → NO_REVIEWER, keeping the tally and announcing nothing', () => {
      const attempt = routedTo(null);
      expect(attempt.giveUpReview().isOk).toBe(true);
      expect(attempt.status).toBe('NO_REVIEWER');
      expect(attempt.autoPassedItems).toBe(1);
      expect(attempt.scoreValue).toBeNull();
      expect(attempt.getDomainEvents()).toHaveLength(0);
    });

    it('is idempotent', () => {
      const attempt = routedTo(null);
      attempt.giveUpReview();
      expect(attempt.giveUpReview().isOk).toBe(true);
      expect(attempt.status).toBe('NO_REVIEWER');
    });

    it('leaves a teacher’s work in the queue', () => {
      const attempt = routedTo('school-1');
      expect(attempt.giveUpReview().isFail).toBe(true);
      expect(attempt.status).toBe('ROUTED_FOR_REVIEW');
    });

    it('fails on work that is not waiting for review', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      const result = attempt.giveUpReview();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
      expect(attempt.status).toBe('SUBMITTED');
    });
  });

  // Plan 80, step 3b — a model answers a school's work first.
  describe('reviewByAi() on a school’s work', () => {
    const AUTO_ACCEPT_AT = new Date('2026-11-01T09:00:00Z');
    const AT = new Date('2026-10-25T09:05:00Z');
    const approved = { outcome: 'approved' as const, decisions: [], comment: 'Bra.', score: 100, passed: true };
    const returned = {
      outcome: 'returned' as const,
      decisions: [{ itemId: 'i1', approved: false }],
      comment: 'Se på ordstillingen.',
      score: 0,
    };

    const routed = (policy: AttemptReviewAiPolicy | null) => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId: 'school-1',
        containerId: null,
        groupId: null,
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });
      attempt.submit({}, 'h');
      attempt.routeForReview({ autoPassedItems: 1, totalItems: 3 }, null, policy);
      attempt.clearDomainEvents();
      return attempt;
    };
    const firstThenTeacher = { mode: 'ai_then_teacher' as const, autoAcceptAt: AUTO_ACCEPT_AT, teacherDrawn: false };
    const sampling = (teacherDrawn: boolean) => ({
      mode: 'ai_with_sampling' as const,
      autoAcceptAt: AUTO_ACCEPT_AT,
      teacherDrawn,
    });

    it('takes none where the school has a teacher answer alone', () => {
      const result = routed(null).reviewByAi(approved);
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('keeps it provisional in ai_then_teacher: the work waits, nothing is announced', () => {
      const attempt = routed(firstThenTeacher);

      const result = attempt.reviewByAi(approved, {}, AT);

      expect(result.value).toBe('provisional');
      expect(attempt.status).toBe('ROUTED_FOR_REVIEW');
      expect(attempt.scoreValue).toBeNull();
      expect(attempt.reviewedBy).toBeNull();
      expect(attempt.getDomainEvents()).toHaveLength(0);
      expect(attempt.provisionalAiVerdict).toMatchObject({ outcome: 'approved', score: 100, at: AT });
      expect(attempt.pendingAiVerdict()).toEqual({
        outcome: 'approved',
        comment: 'Bra.',
        at: AT,
        countsAt: AUTO_ACCEPT_AT,
      });
    });

    it('takes one answer only: the learner has read it', () => {
      const attempt = routed(firstThenTeacher);
      attempt.reviewByAi(approved);
      expect(attempt.reviewByAi(returned).isFail).toBe(true);
      expect(attempt.provisionalAiVerdict?.outcome).toBe('approved');
    });

    it('closes the work at once in sampling when the draw passed it by and the model credits it', () => {
      const attempt = routed(sampling(false));

      const result = attempt.reviewByAi(approved);

      expect(result.value).toBe('final');
      expect(attempt.status).toBe('SCORED');
      expect(attempt.reviewedBy).toBe('ai');
      expect(attempt.provisionalAiVerdict).toBeNull();
      const scored = attempt.getDomainEvents().find((e) => e instanceof AttemptScoredEvent) as AttemptScoredEvent;
      expect(scored.payload).toMatchObject({ reviewedBy: 'ai', reviewOutcome: 'approved' });
    });

    it.each([
      ['the draw sent it to a teacher', sampling(true), approved, {}],
      ['the model sends it back', sampling(false), returned, {}],
      ['the model credits none of it', sampling(false), { ...approved, passed: false }, {}],
      ['the model contradicts the auto-check', sampling(false), approved, { disagreesWithMachine: true }],
    ])('keeps it provisional in sampling when %s', (_case, policy, verdict, opts) => {
      const attempt = routed(policy);
      expect(attempt.reviewByAi(verdict, opts).value).toBe('provisional');
      expect(attempt.status).toBe('ROUTED_FOR_REVIEW');
      expect(attempt.getDomainEvents()).toHaveLength(0);
    });

    it('wants a word on a provisional return too', () => {
      const attempt = routed(firstThenTeacher);
      const result = attempt.reviewByAi({ ...returned, comment: null });
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(ReviewCommentRequiredError);
      expect(attempt.provisionalAiVerdict).toBeNull();
    });

    it('lets the teacher’s verdict count, and keeps the model’s beside it', () => {
      const attempt = routed(firstThenTeacher);
      attempt.reviewByAi(returned);

      expect(attempt.review({ ...approved, reviewerId: 'teacher-1' }).isOk).toBe(true);

      expect(attempt.status).toBe('SCORED');
      expect(attempt.reviewedBy).toBe('teacher');
      expect(attempt.pendingAiVerdict()).toBeNull();
      expect(attempt.provisionalAiVerdict?.outcome).toBe('returned');
    });

    // Plan 80, step 6c: what the teacher's letter is folded against as the model's quality.
    const MODEL = { capability: 'review_direct', modelId: 'm1', promptVersion: 'review_direct@2' };
    const letterOf = (attempt: Attempt) =>
      attempt.getDomainEvents().find((e) => e.eventType === 'exercise.attempt.reviewed');

    it('tells the teacher’s letter what the model said, and which model said it', () => {
      const attempt = routed(firstThenTeacher);
      attempt.reviewByAi(returned, { model: MODEL });

      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(letterOf(attempt)?.payload).toMatchObject({
        outcome: 'approved',
        aiVerdict: { ...MODEL, outcome: 'returned' },
      });
    });

    it('names no model for a verdict kept before it was recorded', () => {
      const attempt = routed(firstThenTeacher);
      attempt.reviewByAi(approved);

      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(letterOf(attempt)?.payload).toMatchObject({
        aiVerdict: { capability: 'review_direct', modelId: null, promptVersion: null, outcome: 'approved' },
      });
    });

    it('carries no model verdict on a letter where no model answered', () => {
      const attempt = routed(firstThenTeacher);
      attempt.review({ ...approved, reviewerId: 'teacher-1' });
      expect(letterOf(attempt)?.payload).not.toHaveProperty('aiVerdict');
    });

    it('survives the round trip through persistence', () => {
      const attempt = routed(firstThenTeacher);
      attempt.reviewByAi(approved, { model: MODEL }, AT);
      const row = AttemptMapper.toPersistence(attempt);
      // The JSON column comes back as JSON: its date as a string.
      const restored = AttemptMapper.toDomain({
        ...row,
        reviewAiVerdict: JSON.parse(JSON.stringify(row.reviewAiVerdict)),
      });
      expect(restored.pendingAiVerdict()).toEqual({
        outcome: 'approved',
        comment: 'Bra.',
        at: AT,
        countsAt: AUTO_ACCEPT_AT,
      });
      expect(restored.provisionalAiVerdict?.model).toEqual(MODEL);
    });
  });

  describe('acceptAiVerdictAtTerm()', () => {
    // Plan 80, step 4: no teacher answered by the term, the model's verdict counts.
    const TERM = new Date('2026-11-01T09:00:00Z');
    const AFTER = new Date('2026-11-01T09:05:00Z');
    const approved = { outcome: 'approved' as const, decisions: [], comment: 'Bra.', score: 80, passed: true };
    const returned = {
      outcome: 'returned' as const,
      decisions: [{ itemId: 'i1', approved: false }],
      comment: 'Se på ordstillingen.',
      score: 0,
    };

    const withVerdict = (verdict: typeof approved | typeof returned | null, autoAcceptAt: Date | null = TERM) => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId: 'school-1',
        containerId: null,
        groupId: null,
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });
      attempt.submit({}, 'h');
      attempt.routeForReview({ autoPassedItems: 1, totalItems: 3 }, null, {
        mode: 'ai_then_teacher',
        autoAcceptAt,
        teacherDrawn: false,
      });
      if (verdict) attempt.reviewByAi(verdict);
      attempt.clearDomainEvents();
      return attempt;
    };

    it('closes the work by the model’s verdict, as a model’s evidence dated by the hand-in', () => {
      const attempt = withVerdict(approved);

      expect(attempt.acceptAiVerdictAtTerm(AFTER).isOk).toBe(true);

      expect(attempt.status).toBe('SCORED');
      expect(attempt.scoreValue).toBe(80);
      expect(attempt.reviewedBy).toBe('ai');
      expect(attempt.acceptedAtTerm).toBe(true);
      expect(attempt.pendingAiVerdict()).toBeNull();
      expect(attempt.deliveredVerdict()).toBeNull();
      const scored = attempt.getDomainEvents().find((e) => e instanceof AttemptScoredEvent) as AttemptScoredEvent;
      expect(scored.payload).toMatchObject({
        reviewedBy: 'ai',
        reviewOutcome: 'approved',
        attemptedAt: (attempt.submittedAt as Date).toISOString(),
      });
      // No letter: a teacher did not answer.
      expect(attempt.getDomainEvents().map((e) => e.eventType)).not.toContain('exercise.attempt.reviewed');
    });

    it('sends the work back when that is what the model said', () => {
      const attempt = withVerdict(returned);

      expect(attempt.acceptAiVerdictAtTerm(AFTER).isOk).toBe(true);

      expect(attempt.status).toBe('RETURNED');
      expect(attempt.acceptedAtTerm).toBe(true);
      const event = attempt.getDomainEvents()[0];
      expect(event.payload).toMatchObject({
        reviewedBy: 'ai',
        reviewOutcome: 'returned',
        attemptedAt: (attempt.submittedAt as Date).toISOString(),
      });
    });

    it.each([
      ['before the term', withVerdict(approved), TERM.getTime() - 1],
      ['with no model verdict', withVerdict(null), AFTER.getTime()],
      ['with no term', withVerdict(approved, null), AFTER.getTime()],
    ])('refuses %s', (_case, attempt, at) => {
      const result = attempt.acceptAiVerdictAtTerm(new Date(at));
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
      expect(attempt.status).toBe('ROUTED_FOR_REVIEW');
      expect(attempt.getDomainEvents()).toHaveLength(0);
    });

    it('refuses once a teacher has answered', () => {
      const attempt = withVerdict(approved);
      attempt.review({ ...returned, reviewerId: 'teacher-1' });

      expect(attempt.acceptAiVerdictAtTerm(AFTER).isFail).toBe(true);
      expect(attempt.reviewedBy).toBe('teacher');
      expect(attempt.acceptedAtTerm).toBe(false);
    });

    it('is not a term acceptance when the model closed the work at once', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.routeForReview({ autoPassedItems: 0, totalItems: 1 });
      attempt.reviewByAi(approved);
      expect(attempt.reviewedBy).toBe('ai');
      expect(attempt.acceptedAtTerm).toBe(false);
    });
  });

  describe('review() after the term', () => {
    // Plan 80, step 4b (R5): a teacher answers work the model's verdict closed at the term.
    const TERM = new Date('2026-11-01T09:00:00Z');
    const AFTER = new Date('2026-11-01T09:05:00Z');
    const approved = { outcome: 'approved' as const, decisions: [], comment: 'Bra.', score: 80, passed: true };
    const returned = {
      outcome: 'returned' as const,
      decisions: [{ itemId: 'i1', approved: false }],
      comment: 'Se på ordstillingen.',
      score: 0,
    };

    const acceptedAtTerm = (verdict: typeof approved | typeof returned) => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId: 'school-1',
        containerId: null,
        groupId: null,
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });
      attempt.submit({}, 'h');
      attempt.routeForReview({ autoPassedItems: 1, totalItems: 3 }, null, {
        mode: 'ai_then_teacher',
        autoAcceptAt: TERM,
        teacherDrawn: false,
      });
      attempt.reviewByAi(verdict);
      attempt.acceptAiVerdictAtTerm(AFTER);
      attempt.clearDomainEvents();
      return attempt;
    };
    const completed = (attempt: Attempt) =>
      attempt.getDomainEvents().find((e) => e.eventType === 'exercise.attempt.completed');
    const letter = (attempt: Attempt) =>
      attempt.getDomainEvents().find((e) => e.eventType === 'exercise.attempt.reviewed');

    it('sends back work the model approved: no score, progress hears it, memory does not', () => {
      const attempt = acceptedAtTerm(approved);
      expect(attempt.revisableAfterTerm).toBe(true);

      expect(attempt.review({ ...returned, reviewerId: 'teacher-1' }).isOk).toBe(true);

      expect(attempt.status).toBe('RETURNED');
      expect(attempt.scoreValue).toBeNull();
      expect(attempt.passed).toBeNull();
      expect(attempt.reviewedBy).toBe('teacher');
      expect(attempt.acceptedAtTerm).toBe(false);
      expect(attempt.deliveredVerdict()).toMatchObject({ outcome: 'returned', reviewerId: 'teacher-1' });
      expect(completed(attempt)?.payload).toMatchObject({
        reviewOutcome: 'returned',
        revisesVerdict: true,
        attemptedAt: (attempt.submittedAt as Date).toISOString(),
      });
      expect(completed(attempt)?.payload).not.toHaveProperty('reviewedBy');
      expect(letter(attempt)?.payload).toMatchObject({
        outcome: 'returned',
        revisesVerdict: true,
        aiVerdict: { outcome: 'approved' },
      });
      // What the model said stays beside the teacher's verdict.
      expect(attempt.provisionalAiVerdict?.outcome).toBe('approved');
    });

    it('approves work the model sent back', () => {
      const attempt = acceptedAtTerm(returned);

      expect(attempt.review({ ...approved, score: 100, reviewerId: 'teacher-1' }).isOk).toBe(true);

      expect(attempt.status).toBe('SCORED');
      expect(attempt.scoreValue).toBe(100);
      expect(attempt.reviewedBy).toBe('teacher');
      expect(completed(attempt)?.payload).toMatchObject({ completed: true, passed: true, revisesVerdict: true });
      expect(completed(attempt)?.payload).not.toHaveProperty('reviewOutcome');
      expect(letter(attempt)?.payload).toMatchObject({ outcome: 'approved', score: 100, revisesVerdict: true });
    });

    it('takes one teacher’s verdict only', () => {
      const attempt = acceptedAtTerm(approved);
      attempt.review({ ...approved, reviewerId: 'teacher-1' });
      attempt.clearDomainEvents();

      expect(attempt.revisableAfterTerm).toBe(false);
      expect(attempt.review({ ...returned, reviewerId: 'teacher-2' }).isFail).toBe(true);
      expect(attempt.getDomainEvents()).toHaveLength(0);
    });

    it('lets the teacher hold the card while they answer', () => {
      const attempt = acceptedAtTerm(approved);
      expect(attempt.claimForReview('teacher-1', AFTER).isOk).toBe(true);
    });

    it('does not reopen work the model closed at once, nor a teacher’s verdict', () => {
      const atOnce = makeAttempt();
      atOnce.submit({}, 'h');
      atOnce.routeForReview({ autoPassedItems: 0, totalItems: 1 });
      atOnce.reviewByAi(approved);
      expect(atOnce.review({ ...returned, reviewerId: 'teacher-1' }).isFail).toBe(true);
      expect(atOnce.claimForReview('teacher-1').isFail).toBe(true);

      const ordinary = makeAttempt();
      ordinary.submit({}, 'h');
      ordinary.routeForReview({ autoPassedItems: 0, totalItems: 1 });
      ordinary.review({ ...approved, reviewerId: 'teacher-1' });
      ordinary.clearDomainEvents();
      expect(ordinary.review({ ...returned, reviewerId: 'teacher-2' }).isFail).toBe(true);
    });

    it('carries no revision on a teacher’s verdict before the term', () => {
      const attempt = makeAttempt();
      attempt.snapshotReviewContext({
        schoolId: 'school-1',
        containerId: null,
        groupId: null,
        exercisePath: null,
        previousAttemptId: null,
        revisionCount: 0,
      });
      attempt.submit({}, 'h');
      attempt.routeForReview({ autoPassedItems: 1, totalItems: 3 }, null, {
        mode: 'ai_then_teacher',
        autoAcceptAt: TERM,
        teacherDrawn: false,
      });
      attempt.reviewByAi(returned);
      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(completed(attempt)?.payload).not.toHaveProperty('revisesVerdict');
      expect(letter(attempt)?.payload).not.toHaveProperty('revisesVerdict');
    });
  });

  // Plan 81, step 4: how long a teacher worked on the card, for the review-time norm.
  // `review()` stamps its own clock, so the sittings below start in the past.
  describe('review handling time', () => {
    const approved = { outcome: 'approved' as const, decisions: [], comment: null, score: 80, passed: true };
    const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

    const waiting = () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.routeForReview();
      return attempt;
    };

    it('starts on the first claim and measures it at the verdict', () => {
      const attempt = waiting();
      const start = minutesAgo(5);
      attempt.claimForReview('teacher-1', start);
      expect(attempt.reviewStartedAt).toEqual(start);

      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(attempt.reviewHandlingSeconds).toBeGreaterThanOrEqual(299);
      expect(attempt.reviewHandlingSeconds).toBeLessThanOrEqual(301);
      expect(attempt.reviewStartedAt).toBeNull();
    });

    it('keeps the start through an extension', () => {
      const attempt = waiting();
      const start = minutesAgo(10);
      attempt.claimForReview('teacher-1', start);
      attempt.claimForReview('teacher-1', minutesAgo(2));

      expect(attempt.reviewStartedAt).toEqual(start);
    });

    it('begins again after the marker lapsed', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1', minutesAgo(40));
      const back = minutesAgo(3);
      attempt.claimForReview('teacher-1', back);

      expect(attempt.reviewStartedAt).toEqual(back);
    });

    it('begins again for a colleague who claims a lapsed card', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1', minutesAgo(40));
      const theirs = minutesAgo(3);
      attempt.claimForReview('teacher-2', theirs);

      expect(attempt.reviewStartedAt).toEqual(theirs);
    });

    it('does not move for a colleague whose claim was turned away', () => {
      const attempt = waiting();
      const start = minutesAgo(5);
      attempt.claimForReview('teacher-1', start);
      attempt.claimForReview('teacher-2');

      expect(attempt.reviewStartedAt).toEqual(start);
    });

    it('is cleared by a release', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1', minutesAgo(5));
      attempt.releaseReview('teacher-1');
      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(attempt.reviewStartedAt).toBeNull();
      expect(attempt.reviewHandlingSeconds).toBeNull();
    });

    it('caps an abandoned tab at an hour', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1', minutesAgo(180));
      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(attempt.reviewHandlingSeconds).toBe(3600);
    });

    it('raises a click-through to thirty seconds', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1');
      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(attempt.reviewHandlingSeconds).toBe(30);
    });

    it('measures nothing for a verdict over a colleague’s claim', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1', minutesAgo(5));
      attempt.review({ ...approved, reviewerId: 'teacher-2' });

      expect(attempt.reviewHandlingSeconds).toBeNull();
    });

    it('measures nothing for a verdict nobody claimed — a batch approval', () => {
      const attempt = waiting();
      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      expect(attempt.reviewHandlingSeconds).toBeNull();
    });

    it('is not written by a model’s verdict', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1', minutesAgo(5));
      attempt.reviewByAi(approved);

      expect(attempt.reviewHandlingSeconds).toBeNull();
      expect(attempt.reviewStartedAt).toBeNull();
    });

    it('survives the trip through persistence', () => {
      const attempt = waiting();
      attempt.claimForReview('teacher-1', minutesAgo(5));
      attempt.review({ ...approved, reviewerId: 'teacher-1' });

      const back = AttemptMapper.toDomain(AttemptMapper.toPersistence(attempt) as never);
      expect(back.reviewHandlingSeconds).toBe(attempt.reviewHandlingSeconds);
    });
  });

  describe('abandon()', () => {
    it('transitions IN_PROGRESS → ABANDONED', () => {
      const attempt = makeAttempt();
      const result = attempt.abandon();
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('ABANDONED');
    });

    it('transitions SUBMITTED → ABANDONED', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      const result = attempt.abandon();
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('ABANDONED');
    });

    it('is idempotent when already ABANDONED', () => {
      const attempt = makeAttempt();
      attempt.abandon();
      const result = attempt.abandon();
      expect(result.isOk).toBe(true);
      expect(attempt.status).toBe('ABANDONED');
    });

    it('fails when SCORED', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.score(80, true, null, null);
      const result = attempt.abandon();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });

    it('fails when ROUTED_FOR_REVIEW', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');
      attempt.routeForReview();
      const result = attempt.abandon();
      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(InvalidAttemptTransitionError);
    });
  });

  describe('addTimeSpent()', () => {
    it('accumulates time across multiple calls', () => {
      const attempt = makeAttempt();
      attempt.addTimeSpent(10);
      attempt.addTimeSpent(20);
      attempt.addTimeSpent(5);
      expect(attempt.timeSpentSeconds).toBe(35);
    });

    it('ignores non-positive values', () => {
      const attempt = makeAttempt();
      attempt.addTimeSpent(0);
      attempt.addTimeSpent(-10);
      expect(attempt.timeSpentSeconds).toBe(0);
    });

    it('accumulates time even after submission', () => {
      const attempt = makeAttempt();
      attempt.addTimeSpent(30);
      attempt.submit({}, 'h');
      attempt.addTimeSpent(10);
      expect(attempt.timeSpentSeconds).toBe(40);
    });
  });

  describe('reconstitute()', () => {
    it('restores all fields without raising events', () => {
      const now = new Date();
      const attempt = Attempt.reconstitute({
        id: 'restored-id',
        userId: 'u2',
        exerciseId: 'e2',
        assignmentId: 'a1',
        enrollmentId: null,
        templateCode: 'match_pairs',
        targetLanguage: 'fr',
        difficultyLevel: 'C1',
        checkMode: 'PRACTICE',
        practicedAtoms: [],
        status: 'SCORED',
        score: 90,
        passed: true,
        timeSpentSeconds: 120,
        submittedAnswer: { pairs: [] },
        validationDetails: { correct: 5, total: 5 },
        feedback: null,
        answerHash: 'abc',
        revisionCount: 0,
        startedAt: now,
        submittedAt: now,
        scoredAt: now,
      });

      expect(attempt.id).toBe('restored-id');
      expect(attempt.status).toBe('SCORED');
      expect(attempt.scoreValue).toBe(90);
      expect(attempt.timeSpentSeconds).toBe(120);
      expect(attempt.getDomainEvents()).toHaveLength(0);
    });
  });
  describe('a hand-in after a rehearsal that helped (plan 91, 1.8-95)', () => {
    const open = (assistedChecks: number, templateCode = 'writing_task') =>
      Attempt.reconstitute({
        id: 'att-a',
        userId: 'user-1',
        exerciseId: 'ex-1',
        assignmentId: null,
        enrollmentId: null,
        templateCode,
        targetLanguage: 'nb',
        difficultyLevel: 'B1',
        checkMode: 'PRACTICE',
        practicedAtoms: [],
        status: 'IN_PROGRESS',
        score: null,
        passed: null,
        timeSpentSeconds: 0,
        submittedAnswer: null,
        validationDetails: null,
        feedback: null,
        answerHash: null,
        revisionCount: 0,
        recheckCount: 0,
        answersRevealed: false,
        selfChecksUsed: 0,
        startedAt: new Date(),
        submittedAt: null,
        scoredAt: null,
        assistedChecks,
      } as never);
    const scored = (attempt: Attempt) =>
      attempt.getDomainEvents().find((e) => e instanceof AttemptScoredEvent) as AttemptScoredEvent | undefined;

    it('tells memory on a machine score', () => {
      const attempt = open(1);
      attempt.submit({}, 'h');
      attempt.score(100, true, null, null);
      expect(scored(attempt)!.payload.assisted).toBe(true);
    });

    it('tells memory on a teacher’s approval', () => {
      const attempt = open(2);
      attempt.submit({}, 'h');
      attempt.routeForReview();
      attempt.review({ outcome: 'approved', decisions: [], comment: 'Bra.', score: 95, passed: true, reviewerId: 't-1' });
      expect(scored(attempt)!.payload).toMatchObject({ score: 95, assisted: true });
    });

    it('tells memory on the learner’s own rating', () => {
      const attempt = open(1);
      attempt.submit({}, 'h');
      attempt.closeWithoutReviewer();
      attempt.rateSelf('GOOD');
      expect(scored(attempt)!.payload).toMatchObject({ selfRated: true, assisted: true });
    });

    it('says nothing when no rehearsal helped', () => {
      const attempt = open(0);
      attempt.submit({}, 'h');
      attempt.score(100, true, null, null);
      expect(scored(attempt)!.payload).not.toHaveProperty('assisted');
    });

    it('is read from the row and never written back by a whole-row save', () => {
      const attempt = open(3);
      expect(attempt.assistedChecks).toBe(3);
      expect(AttemptMapper.toPersistence(attempt)).not.toHaveProperty('assistedChecks');
    });
  });

  describe('useSelfCheck()', () => {
    it('spends checks up to the exercise\'s budget and then refuses', () => {
      const attempt = makeAttempt();

      expect(attempt.useSelfCheck(2).isOk).toBe(true);
      expect(attempt.selfChecksUsed).toBe(1);
      expect(attempt.useSelfCheck(2).isOk).toBe(true);
      expect(attempt.selfChecksUsed).toBe(2);

      const spent = attempt.useSelfCheck(2);
      expect(spent.isFail).toBe(true);
      expect(spent.error).toBeInstanceOf(InvalidAttemptTransitionError);
      // A refused check costs nothing.
      expect(attempt.selfChecksUsed).toBe(2);
    });

    it('refuses outright when the exercise offers none', () => {
      const attempt = makeAttempt();
      const result = attempt.useSelfCheck(0);

      expect(result.isFail).toBe(true);
      expect(attempt.selfChecksUsed).toBe(0);
    });

    it('refuses once the answer is in — the machine does not grade this twice', () => {
      const attempt = makeAttempt();
      attempt.submit({}, 'h');

      const result = attempt.useSelfCheck(3);
      expect(result.isFail).toBe(true);
      expect(attempt.selfChecksUsed).toBe(0);
    });
  });
  describe('answerQuestion()', () => {
    const answer = (questionId: string, verdict: 'pass' | 'partial' | 'fail' = 'pass') => ({
      questionId,
      text: 'Alle må ha lys foran og bak når det er mørkt.',
      verdict,
    });

    it('records each answer once, in the order they were handed in', () => {
      const attempt = makeAttempt();

      expect(attempt.answerQuestion(answer('q1')).isOk).toBe(true);
      expect(attempt.answerQuestion(answer('q2', 'partial')).isOk).toBe(true);

      expect(attempt.answeredQuestions.map((a) => a.questionId)).toEqual(['q1', 'q2']);
      expect(attempt.answeredQuestions[1]).toMatchObject({ verdict: 'partial' });
      expect(attempt.answeredQuestions[0]?.answeredAt).toBeInstanceOf(Date);
    });

    it('refuses a second answer to the same question', () => {
      // IMPLEMENTATION.md puts this in the model rather than the UI: the review queue
      // assumes one answer per student per question, and a hidden button is one replayed
      // request away from two.
      const attempt = makeAttempt();
      attempt.answerQuestion(answer('q1'));

      const again = attempt.answerQuestion({ questionId: 'q1', text: 'Noe annet.', verdict: 'fail' });
      expect(again.isFail).toBe(true);
      expect(again.error).toBeInstanceOf(InvalidAttemptTransitionError);
      // A refused answer changes nothing — the first one still stands.
      expect(attempt.answeredQuestions).toHaveLength(1);
      expect(attempt.answeredQuestions[0]?.verdict).toBe('pass');
    });

    it('refuses once the set is no longer open', () => {
      const attempt = makeAttempt();
      attempt.submit({ answers: [] }, 'hash');

      const late = attempt.answerQuestion(answer('q1'));
      expect(late.isFail).toBe(true);
      expect(attempt.answeredQuestions).toHaveLength(0);
    });

    it('hands back a copy, so the list cannot be appended to from outside', () => {
      const attempt = makeAttempt();
      attempt.answerQuestion(answer('q1'));

      attempt.answeredQuestions.push(answer('q2') as never);
      expect(attempt.answeredQuestions).toHaveLength(1);
    });
  });
  describe('checkRow()', () => {
    const board = (rowId: string, solved = false, revealed = false) => ({
      rowId,
      placement: { 'f-sub': ['c1'], 'f-v': ['c3'] },
      solved,
      revealed,
    });

    it('counts the checks on a sentence and keeps the last board', () => {
      // Unlike an answer, a check decides nothing: the handoff gives the student `Rett
      // opp` and unlimited retries, and the counter is what they see as `Forsøk N`.
      const attempt = makeAttempt();

      expect(attempt.checkRow(board('r1')).isOk).toBe(true);
      expect(attempt.checkRow(board('r1')).isOk).toBe(true);

      expect(attempt.checkedRows).toHaveLength(1);
      expect(attempt.checkedRows[0]).toMatchObject({ rowId: 'r1', attempts: 2, solved: false });
      expect(attempt.checkedRows[0]?.checkedAt).toBeInstanceOf(Date);
    });

    it('refuses a sentence that is already solved', () => {
      const attempt = makeAttempt();
      attempt.checkRow(board('r1', true));

      const again = attempt.checkRow(board('r1'));
      expect(again.isFail).toBe(true);
      expect(again.error).toBeInstanceOf(InvalidAttemptTransitionError);
      // A refused check changes nothing — the solved board still stands.
      expect(attempt.checkedRows[0]?.solved).toBe(true);
      expect(attempt.checkedRows[0]?.attempts).toBe(1);
    });

    it('refuses a sentence that was revealed, and does not spend an attempt on the reveal', () => {
      // `Vis riktig skjema` puts the answer on the board. Anything checked afterwards
      // would be the answer handed straight back, so the refusal is the model's, not the
      // runner's disabled button.
      const attempt = makeAttempt();
      attempt.checkRow(board('r1'));
      attempt.checkRow({ ...board('r1'), revealed: true });

      expect(attempt.checkedRows[0]).toMatchObject({ revealed: true, attempts: 1 });
      expect(attempt.checkRow(board('r1')).isFail).toBe(true);
    });

    it('keeps the sentences apart', () => {
      const attempt = makeAttempt();
      attempt.checkRow(board('r1', true));
      attempt.checkRow(board('r2'));

      expect(attempt.checkedRows.map((row) => row.rowId)).toEqual(['r1', 'r2']);
    });

    it('refuses once the set is no longer open', () => {
      const attempt = makeAttempt();
      attempt.submit({ rows: [] }, 'hash');

      expect(attempt.checkRow(board('r1')).isFail).toBe(true);
      expect(attempt.checkedRows).toHaveLength(0);
    });

    it('hands back copies, so the state cannot be edited from outside', () => {
      const attempt = makeAttempt();
      attempt.checkRow(board('r1'));

      attempt.checkedRows[0]!.revealed = true;
      attempt.checkedRows.push(board('r2') as never);

      expect(attempt.checkedRows).toHaveLength(1);
      expect(attempt.checkedRows[0]?.revealed).toBe(false);
    });
  });
  describe('pickOption()', () => {
    const pick = (
      questionId: string,
      optionId: string | null,
      over: { correct?: boolean; closed?: boolean; revealed?: boolean; eliminated?: string[] } = {},
    ) => ({
      questionId,
      optionId,
      correct: over.correct ?? false,
      closed: over.closed ?? false,
      revealed: over.revealed ?? false,
      ...(over.eliminated ? { eliminated: over.eliminated } : {}),
    });

    it('keeps the picks in order, because the first one is the only one that scores', () => {
      const attempt = makeAttempt();

      expect(attempt.pickOption(pick('q1', 'o2')).isOk).toBe(true);
      expect(attempt.pickOption(pick('q1', 'o3')).isOk).toBe(true);

      expect(attempt.pickedOptions).toHaveLength(1);
      expect(attempt.pickedOptions[0]).toMatchObject({ questionId: 'q1', picks: ['o2', 'o3'] });
      expect(attempt.pickedOptions[0]?.pickedAt).toBeInstanceOf(Date);
    });

    it('refuses a pick at a question that is already right', () => {
      const attempt = makeAttempt();
      attempt.pickOption(pick('q1', 'o1', { correct: true, closed: true }));

      const again = attempt.pickOption(pick('q1', 'o2'));
      expect(again.isFail).toBe(true);
      expect(again.error).toBeInstanceOf(InvalidAttemptTransitionError);
      // A refused pick changes nothing — the answer that stood still stands.
      expect(attempt.pickedOptions[0]).toMatchObject({ correct: true, picks: ['o1'] });
    });

    it('refuses a pick at a question whose budget is spent', () => {
      const attempt = makeAttempt();
      attempt.pickOption(pick('q1', 'o2'));
      attempt.pickOption(pick('q1', 'o3', { closed: true }));

      expect(attempt.pickOption(pick('q1', 'o1')).isFail).toBe(true);
      expect(attempt.pickedOptions[0]?.picks).toEqual(['o2', 'o3']);
    });

    it('refuses a revealed question, and spends no try on the reveal itself', () => {
      // «Vis svaret» shows the key. Anything picked afterwards would be the answer
      // handed straight back, so the refusal is the model's rather than a hidden button.
      const attempt = makeAttempt();
      attempt.pickOption(pick('q1', 'o2'));
      attempt.pickOption(pick('q1', null, { closed: true, revealed: true }));

      expect(attempt.pickedOptions[0]).toMatchObject({ revealed: true, picks: ['o2'] });
      expect(attempt.pickOption(pick('q1', 'o1')).isFail).toBe(true);
    });

    it('accumulates the dimmed set rather than dealing it again', () => {
      const attempt = makeAttempt();
      attempt.pickOption(pick('q1', 'o2', { eliminated: ['o2', 'o4'] }));
      // A second 50/50 narrows what is left; the kernel hands back the cumulative set.
      attempt.pickOption(pick('q1', 'o3', { eliminated: ['o2', 'o4', 'o3'] }));

      expect(attempt.pickedOptions[0]?.eliminated).toEqual(['o2', 'o4', 'o3']);
    });

    it('leaves the dimmed set alone when this pick did not fire a 50/50', () => {
      const attempt = makeAttempt();
      attempt.pickOption(pick('q1', 'o2', { eliminated: ['o2', 'o4'] }));
      attempt.pickOption(pick('q1', 'o3'));

      expect(attempt.pickedOptions[0]?.eliminated).toEqual(['o2', 'o4']);
    });

    it('keeps the questions apart', () => {
      const attempt = makeAttempt();
      attempt.pickOption(pick('q1', 'o1', { correct: true, closed: true }));
      attempt.pickOption(pick('q2', 'p2'));

      expect(attempt.pickedOptions.map((q) => q.questionId)).toEqual(['q1', 'q2']);
    });

    it('refuses once the set is no longer open', () => {
      const attempt = makeAttempt();
      attempt.submit({ answers: [] }, 'hash');

      expect(attempt.pickOption(pick('q1', 'o1')).isFail).toBe(true);
      expect(attempt.pickedOptions).toHaveLength(0);
    });

    it('hands back copies, so the state cannot be edited from outside', () => {
      const attempt = makeAttempt();
      attempt.pickOption(pick('q1', 'o2'));

      attempt.pickedOptions[0]!.closed = true;
      attempt.pickedOptions[0]!.picks.push('o1');
      attempt.pickedOptions.push(pick('q2', 'p1') as never);

      expect(attempt.pickedOptions).toHaveLength(1);
      expect(attempt.pickedOptions[0]?.closed).toBe(false);
      expect(attempt.pickedOptions[0]?.picks).toEqual(['o2']);
    });
  });
});

// Plan 63 §2 D/E — the address of each piece, and how the answer had to be produced,
// snapshotted at the start and published with the verdict.
describe('Attempt addresses', () => {
  const addressed = () =>
    Attempt.create({
      userId: 'user-1',
      exerciseId: 'ex-1',
      templateCode: 'word_bank_gap_fill',
      targetLanguage: 'no',
      difficultyLevel: 'B1',
      checkMode: 'PRACTICE',
      practicedAtoms: [],
      axes: { skills: ['written'], focus: ['grammar'], modality: 'recall' },
      itemTargets: [
        { itemKey: 's1#5', atomType: 'grammar_rule_atom', atomId: 'atom-1', role: 'focus' },
        { itemKey: 's1#5', atomType: 'vocabulary_item', atomId: 'word-1', role: 'context' },
        { itemKey: 's2#3', atomType: 'vocabulary_item', atomId: 'word-2', role: 'focus' },
      ],
    });

  const scoredEventOf = (attempt: Attempt) =>
    attempt.getDomainEvents().find((e) => e instanceof AttemptScoredEvent) as AttemptScoredEvent;

  it('hangs each gap verdict on the addresses of that gap', () => {
    // The join is done here, where the snapshot lives, so that no consumer ever has to
    // look a gap key back up against an address the author may since have moved.
    const attempt = addressed();
    attempt.submit({}, 'h');
    attempt.clearDomainEvents();
    attempt.score(50, false, null, null, undefined, [
      { gapKey: 's1#5', correct: true },
      { gapKey: 's2#3', correct: false },
    ]);

    const payload = scoredEventOf(attempt).payload;
    expect(payload.gapResults?.[0]).toEqual({
      gapKey: 's1#5',
      correct: true,
      targets: [
        { atomType: 'grammar_rule_atom', atomId: 'atom-1', role: 'focus' },
        { atomType: 'vocabulary_item', atomId: 'word-1', role: 'context' },
      ],
    });
    expect(payload.gapResults?.[1]?.targets).toEqual([
      { atomType: 'vocabulary_item', atomId: 'word-2', role: 'focus' },
    ]);
  });

  it('leaves an unaddressed gap without a targets key at all', () => {
    // "Nobody addressed this gap" and "this gap is about nothing" are different
    // statements, and only the first is true of the catalogue today.
    const attempt = addressed();
    attempt.submit({}, 'h');
    attempt.clearDomainEvents();
    attempt.score(100, true, null, null, undefined, [{ gapKey: 's9#1', correct: true }]);

    expect(scoredEventOf(attempt).payload.gapResults?.[0]).toEqual({
      gapKey: 's9#1',
      correct: true,
    });
  });

  it('carries the modality with the verdict', () => {
    const attempt = addressed();
    attempt.submit({}, 'h');
    attempt.clearDomainEvents();
    attempt.score(100, true, null, null);

    expect(scoredEventOf(attempt).payload.modality).toBe('recall');
  });

  it('says unknown where nothing judged the template', () => {
    const attempt = makeAttempt();
    attempt.submit({}, 'h');
    attempt.clearDomainEvents();
    attempt.score(100, true, null, null);

    expect(scoredEventOf(attempt).payload.modality).toBe('unknown');
  });

  it('publishes the whole-exercise address for a template that grades as one', () => {
    // A `writing_task` has nothing to point inside; the score of the attempt is the
    // verdict, so the address travels on its own rather than on a gap result.
    const attempt = Attempt.create({
      userId: 'user-1',
      exerciseId: 'ex-1',
      templateCode: 'writing_task',
      targetLanguage: 'no',
      difficultyLevel: 'B1',
      checkMode: 'GRADED',
      practicedAtoms: [],
      axes: { skills: ['written'], focus: [], modality: 'production' },
      itemTargets: [
        { itemKey: null, atomType: 'grammar_rule_atom', atomId: 'atom-7', role: 'focus' },
      ],
    });
    attempt.submit({}, 'h');
    attempt.clearDomainEvents();
    attempt.score(80, true, null, null);

    expect(scoredEventOf(attempt).payload.targets).toEqual([
      { atomType: 'grammar_rule_atom', atomId: 'atom-7', role: 'focus' },
    ]);
  });
});

// Plan 91, 1.8-142: an attempt opened before the return it answers is linked to it later.
describe('Attempt.followReturned', () => {
  it('links an open attempt to the returned work as the next try', () => {
    const attempt = makeAttempt();

    expect(attempt.followReturned({ id: 'returned-1', revisionCount: 1 })).toBe(true);
    expect(attempt.previousAttemptId).toBe('returned-1');
    expect(attempt.revisionCount).toBe(2);
    expect(attempt.followReturned({ id: 'returned-1', revisionCount: 1 })).toBe(false);
  });

  it('keeps the link made at start when there is no return to follow', () => {
    const attempt = makeAttempt();
    attempt.followReturned({ id: 'returned-1', revisionCount: 0 });

    expect(attempt.followReturned(null)).toBe(false);
    expect(attempt.previousAttemptId).toBe('returned-1');
    expect(attempt.revisionCount).toBe(1);
  });

  it('never links a handed-in attempt, nor an attempt to itself', () => {
    const attempt = makeAttempt();
    expect(attempt.followReturned({ id: attempt.id, revisionCount: 0 })).toBe(false);

    attempt.submit({}, 'h');
    expect(attempt.followReturned({ id: 'returned-1', revisionCount: 0 })).toBe(false);
    expect(attempt.previousAttemptId).toBeNull();
    expect(attempt.revisionCount).toBe(0);
  });
});
