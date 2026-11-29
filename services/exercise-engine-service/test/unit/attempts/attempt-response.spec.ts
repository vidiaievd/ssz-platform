import { toAttemptDto } from '../../../src/modules/attempts/presentation/controllers/attempts.controller.js';
import {
  Attempt,
  type AttemptPersistenceProps,
  type AttemptStatus,
} from '../../../src/modules/attempts/domain/entities/attempt.entity.js';

const SNAPSHOT = {
  criteria: [
    {
      id: 'c1',
      name: 'Innhold',
      desc: 'Alle punktene er med',
      weight: 2 as const,
      levels: ['Mangler', 'Delvis', 'Bra', 'Utmerket'] as [string, string, string, string],
    },
  ],
  passScore: 4,
};

function attempt(props: Partial<AttemptPersistenceProps> = {}): Attempt {
  return Attempt.reconstitute({
    id: 'att-1',
    userId: 'student-1',
    exerciseId: 'ex-1',
    assignmentId: null,
    enrollmentId: null,
    templateCode: 'writing_task',
    targetLanguage: 'nb',
    difficultyLevel: 'B1',
    checkMode: 'GRADED',
    practicedAtoms: [],
    status: 'ROUTED_FOR_REVIEW' as AttemptStatus,
    score: null,
    passed: null,
    timeSpentSeconds: 600,
    submittedAnswer: { text: 'Hei Kari, …' },
    validationDetails: null,
    feedback: null,
    answerHash: 'hash',
    revisionCount: 0,
    recheckCount: 0,
    answersRevealed: false,
    selfChecksUsed: 0,
    startedAt: new Date('2026-08-21T10:00:00Z'),
    submittedAt: new Date('2026-08-21T10:20:00Z'),
    scoredAt: null,
    reviewedByUserId: null,
    reviewedAt: null,
    reviewComment: null,
    reviewDecisions: null,
    schoolId: 'school-1',
    containerId: null,
    groupId: null,
    exercisePath: null,
    reviewClaimedBy: null,
    reviewClaimedAt: null,
    previousAttemptId: null,
    autoPassedItems: null,
    totalItems: null,
    draftAnswer: null,
    draftSavedAt: null,
    rubricMarks: null,
    rubricSnapshot: null,
    ...props,
  });
}

describe('toAttemptDto — the rubric a learner may read', () => {
  it('withholds the rubric while the submission is still waiting', () => {
    // The criteria are queued with the work, long before anyone marks it. Sending them
    // now would hand the learner the level descriptors — which live in the answer key
    // exactly because they must not be read while writing — and the marks would be a
    // row of nulls that a card could only draw as zeroes.
    const dto = toAttemptDto(attempt({ rubricSnapshot: SNAPSHOT }));

    expect(dto.rubricSnapshot).toBeNull();
    expect(dto.rubricMarks).toBeNull();
  });

  it('sends the rubric and the marks once a teacher has decided', () => {
    const dto = toAttemptDto(
      attempt({
        status: 'SCORED' as AttemptStatus,
        score: 60,
        passed: true,
        reviewedByUserId: 'teacher-1',
        reviewedAt: new Date('2026-08-21T18:00:00Z'),
        rubricSnapshot: SNAPSHOT,
        rubricMarks: { c1: 3 },
      }),
    );

    expect(dto.rubricMarks).toEqual({ c1: 3 });
    // Whole, descriptors included: after the mark they are the explanation of it.
    expect(dto.rubricSnapshot).toMatchObject({ passScore: 4 });
  });

  it('sends the rubric under a model’s verdict too, for a learner nobody reviews (plan 79, 2.3)', () => {
    const dto = toAttemptDto(
      attempt({
        schoolId: null,
        status: 'RETURNED' as AttemptStatus,
        reviewedAt: new Date('2026-10-24T18:00:00Z'),
        reviewComment: 'Avslutningen mangler.',
        rubricSnapshot: SNAPSHOT,
        rubricMarks: { c1: 1 },
      }),
    );

    expect(dto.reviewedBy).toBe('ai');
    expect(dto.reviewedByUserId).toBeNull();
    expect(dto.rubricMarks).toEqual({ c1: 1 });
    expect(dto.rubricSnapshot).toMatchObject({ passScore: 4 });
  });

  it('reports no rubric at all for the templates graded per item', () => {
    const dto = toAttemptDto(
      attempt({
        templateCode: 'short_answer',
        status: 'SCORED' as AttemptStatus,
        reviewedByUserId: 'teacher-1',
        reviewedAt: new Date('2026-08-21T18:00:00Z'),
      }),
    );

    expect(dto.rubricSnapshot).toBeNull();
    expect(dto.rubricMarks).toBeNull();
  });
});

describe('toAttemptDto — who delivered the verdict (plan 79, 2.3)', () => {
  it('names the teacher’s verdict', () => {
    const dto = toAttemptDto(
      attempt({
        status: 'SCORED' as AttemptStatus,
        reviewedByUserId: 'teacher-1',
        reviewedAt: new Date('2026-08-21T18:00:00Z'),
      }),
    );
    expect(dto.reviewedBy).toBe('teacher');
  });

  it('is null while the work waits, and on a returned attempt the learner resumed', () => {
    expect(toAttemptDto(attempt()).reviewedBy).toBeNull();
    // A resumed return keeps the columns of the verdict it answers; that verdict is not
    // this attempt's any more.
    const resumed = attempt({
      schoolId: null,
      status: 'IN_PROGRESS' as AttemptStatus,
      reviewedAt: new Date('2026-10-24T18:00:00Z'),
    });
    expect(toAttemptDto(resumed).reviewedBy).toBeNull();
  });

  it('is null on a score the machine set', () => {
    const dto = toAttemptDto(
      attempt({ templateCode: 'multiple_choice', status: 'SCORED' as AttemptStatus, score: 80 }),
    );
    expect(dto.reviewedBy).toBeNull();
  });

  it('says a model reads the school work first (OQ-110)', () => {
    expect(toAttemptDto(attempt()).aiFirst).toBe(false);
    const dto = toAttemptDto(
      attempt({ reviewAiPolicy: { mode: 'ai_with_sampling', autoAcceptAt: null, teacherDrawn: true } }),
    );
    expect(dto.aiFirst).toBe(true);
  });

  it('says whose queue routed work waits in — none without a school (plan 79, 2.3c2)', () => {
    expect(toAttemptDto(attempt()).schoolId).toBe('school-1');
    expect(toAttemptDto(attempt({ schoolId: null })).schoolId).toBeNull();
  });
});

describe('toAttemptDto — the questions already handed in', () => {
  it('reads back the learner\'s own answers and the verdicts they were shown', () => {
    const dto = toAttemptDto(
      attempt({
        templateCode: 'short_answer',
        answeredQuestions: [
          {
            questionId: 'q1',
            text: 'I tre år.',
            verdict: 'pass',
            answeredAt: new Date('2026-08-21T10:05:00Z'),
          },
        ],
      }),
    );

    // No `answeredAt`: a runner re-entering the set needs what was written and how it
    // was judged, and the timestamp is the queue's business (plan 51 §8 Q6).
    expect(dto.answeredQuestions).toEqual([
      { questionId: 'q1', text: 'I tre år.', verdict: 'pass' },
    ]);
  });

  it('is empty for a template that answers nothing before it closes', () => {
    expect(toAttemptDto(attempt()).answeredQuestions).toEqual([]);
  });
});

describe('toAttemptDto — the questions of a highlight_in_text attempt (plan 67, phase 8)', () => {
  const STATE = {
    questionId: 'q1',
    checks: 2,
    firstScore: 0.5,
    firstPassed: false,
    passed: true,
    revealed: false,
    closed: true,
  };

  it('reads the question states back from the details of an open attempt', () => {
    const dto = toAttemptDto(
      attempt({
        templateCode: 'highlight_in_text',
        checkMode: 'PRACTICE',
        status: 'IN_PROGRESS' as AttemptStatus,
        validationDetails: { questionId: 'q1', cells: [], questions: [STATE] },
      }),
    );
    expect(dto.questionStates).toEqual([STATE]);
  });

  it('reads them under GRADED too, where the details themselves are withheld', () => {
    const dto = toAttemptDto(
      attempt({
        templateCode: 'highlight_in_text',
        checkMode: 'GRADED',
        status: 'IN_PROGRESS' as AttemptStatus,
        validationDetails: { questionId: 'q1', cells: [], questions: [STATE] },
      }),
    );
    expect(dto.validationDetails).toBeNull();
    expect(dto.questionStates).toEqual([STATE]);
  });

  it('is empty for every other template', () => {
    const dto = toAttemptDto(attempt({ validationDetails: { questions: [STATE] } }));
    expect(dto.questionStates).toEqual([]);
  });
});

describe('toAttemptDto — the segments of a dictation attempt (plan 68 §3.4)', () => {
  const STATE = {
    segmentId: 'a',
    checks: 1,
    firstScore: 1,
    firstPassed: true,
    passed: true,
    revealed: false,
    closed: true,
    lastText: 'På kjøkkenet.',
    lastCheckAt: 1000,
    first: null,
    last: { pct: 100, words: { total: 2, exact: 2, near: 0, wrong: 0, missing: 0, extra: 0 }, ops: [] },
    key: null,
    transcriptSlice: 'På kjøkkenet.',
  };

  it('reads the segment states back, under GRADED too', () => {
    const dto = toAttemptDto(
      attempt({
        templateCode: 'dictation',
        checkMode: 'GRADED',
        status: 'IN_PROGRESS' as AttemptStatus,
        validationDetails: { segmentId: 'a', segments: [STATE] },
      }),
    );
    expect(dto.validationDetails).toBeNull();
    expect(dto.segmentStates).toEqual([STATE]);
    expect(dto.questionStates).toEqual([]);
  });

  it('is empty for every other template', () => {
    const dto = toAttemptDto(attempt({ validationDetails: { segments: [STATE] } }));
    expect(dto.segmentStates).toEqual([]);
  });
});

describe('toAttemptDto — the learner key (plan 91, 1a.3a)', () => {
  it('carries the key it is given, and null without one', () => {
    const key = { templateCode: 'writing_task' as const, model: 'Hei', points: [], rubric: null };
    expect(toAttemptDto(attempt({ status: 'NO_REVIEWER' as AttemptStatus }), key).key).toEqual(key);
    expect(toAttemptDto(attempt()).key).toBeNull();
  });
});
