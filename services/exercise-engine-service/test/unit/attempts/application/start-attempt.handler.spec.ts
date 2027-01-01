import { jest } from '@jest/globals';
import { ReviewContextResolver } from '../../../../src/modules/attempts/application/services/review-context-resolver.js';
import { StartAttemptHandler } from '../../../../src/modules/attempts/application/commands/start-attempt/start-attempt.handler.js';
import { StartAttemptCommand } from '../../../../src/modules/attempts/application/commands/start-attempt/start-attempt.command.js';
import type { IAttemptRepository } from '../../../../src/modules/attempts/domain/repositories/attempt.repository.js';
import type {
  ExercisePlacement,
  IContentClient,
  ExerciseDefinition,
} from '../../../../src/shared/application/ports/content-client.port.js';
import { ContentClientError } from '../../../../src/shared/application/ports/content-client.port.js';
import type { IOrganizationClient } from '../../../../src/shared/application/ports/organization-client.port.js';
import { OrganizationClientError } from '../../../../src/shared/application/ports/organization-client.port.js';
import type { IEventPublisher } from '../../../../src/shared/application/ports/event-publisher.port.js';
import { Result } from '../../../../src/shared/kernel/result.js';
import { Attempt } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';

const makeExerciseDef = (overrides: Partial<ExerciseDefinition['exercise']> = {}): ExerciseDefinition => ({
  exercise: {
    id: 'ex-1',
    templateCode: 'multiple_choice',
    targetLanguage: 'no',
    difficultyLevel: 'A1',
    content: {},
    expectedAnswers: { correct_option_ids: ['A'] },
    answerCheckSettings: null,
    ...overrides,
  },
  template: {
    code: 'multiple_choice',
    contentSchema: {},
    answerSchema: {},
    defaultCheckSettings: {},
    supportedLanguages: null,
  },
  instruction: null,
});

const makePlacement = (overrides: Partial<ExercisePlacement> = {}): ExercisePlacement => ({
  containerId: 'course-1',
  containerTitle: 'Ny i Norge A2',
  moduleId: 'module-1',
  moduleTitle: 'Leksjon 7',
  exerciseTitle: 'Perfektum',
  ownerSchoolId: 'school-1',
  ownerUserId: 'author-1',
  ...overrides,
});

const returnedAttempt = (revisionCount: number) =>
  Attempt.reconstitute({
    id: 'attempt-prev',
    userId: 'user-1',
    exerciseId: 'ex-1',
    assignmentId: null,
    enrollmentId: null,
    templateCode: 'multiple_choice',
    targetLanguage: 'no',
    difficultyLevel: 'A1',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    status: 'RETURNED',
    score: null,
    passed: null,
    timeSpentSeconds: 0,
    submittedAnswer: null,
    validationDetails: null,
    feedback: null,
    answerHash: null,
    revisionCount,
    answersRevealed: false,
    selfChecksUsed: 0,
    startedAt: new Date(),
    submittedAt: new Date(),
    scoredAt: null,
    reviewedByUserId: 'teacher-1',
    reviewedAt: new Date(),
    reviewComment: 'Try again',
    reviewDecisions: null,
    schoolId: null,
    containerId: null,
    groupId: null,
    exercisePath: null,
    reviewClaimedBy: null,
    reviewClaimedAt: null,
    previousAttemptId: null,
    autoPassedItems: null,
    totalItems: null,
  });

const makeRepo = (): jest.Mocked<IAttemptRepository> => ({
  findById: jest.fn<IAttemptRepository['findById']>(),
  findInProgress: jest.fn<IAttemptRepository['findInProgress']>().mockResolvedValue(null),
  findOpenBoard: jest.fn<IAttemptRepository['findOpenBoard']>().mockResolvedValue(null),
  findLatestReturned: jest
    .fn<IAttemptRepository['findLatestReturned']>()
    .mockResolvedValue(null),
  findAllInProgressByExercise: jest.fn<IAttemptRepository['findAllInProgressByExercise']>(),
  findAllByUser: jest.fn<IAttemptRepository['findAllByUser']>(),
  linkToReturned: jest.fn<IAttemptRepository['linkToReturned']>().mockResolvedValue(true),
  save: jest.fn<IAttemptRepository['save']>().mockResolvedValue(undefined),
  saveAll: jest.fn<IAttemptRepository['saveAll']>().mockResolvedValue(undefined),
});

const makeContentClient = (): jest.Mocked<IContentClient> => ({
  getExerciseForAttempt: jest.fn<IContentClient['getExerciseForAttempt']>(),
  canViewExercise: jest
    .fn<IContentClient['canViewExercise']>()
    .mockResolvedValue(Result.ok(true)),
  getPracticedAtoms: jest
    .fn<IContentClient['getPracticedAtoms']>()
    .mockResolvedValue(Result.ok([])),
  getExercisePlacement: jest
    .fn<IContentClient['getExercisePlacement']>()
    .mockResolvedValue(Result.ok(makePlacement())),
});

const makeOrganizationClient = (): jest.Mocked<IOrganizationClient> => ({
  getMemberRole: jest.fn<IOrganizationClient['getMemberRole']>(),
  resolveLearnerReviewContext: jest
    .fn<IOrganizationClient['resolveLearnerReviewContext']>()
    .mockResolvedValue(
      Result.ok({ schoolId: 'school-1', groupId: 'group-1', groupName: 'A2 Kveld' }),
    ),
});

const makePublisher = (): jest.Mocked<IEventPublisher> => ({
  publish: jest.fn<IEventPublisher['publish']>().mockResolvedValue(undefined),
});

const makeHandler = (
  repo: IAttemptRepository,
  contentClient: IContentClient,
  organizationClient: IOrganizationClient,
  publisher: IEventPublisher,
) =>
  new StartAttemptHandler(
    repo as any,
    contentClient as any,
    new ReviewContextResolver(contentClient as any, organizationClient as any),
    publisher as any,
  );

const cmd = new StartAttemptCommand('user-1', 'ex-1', 'no', null, null, 'PRACTICE');

/** An open attempt, optionally holding work already done on it. */
const inProgress = (
  answeredQuestions: Array<{ questionId: string; text: string; verdict: 'pass' | 'partial' | 'fail'; answeredAt: Date }> = [],
  templateCode = 'short_answer',
  checkedRows: Array<{
    rowId: string;
    attempts: number;
    placement: Record<string, string[]>;
    solved: boolean;
    revealed: boolean;
    checkedAt: Date;
  }> = [],
  validationDetails: unknown = null,
) =>
  Attempt.reconstitute({
    id: 'attempt-open',
    userId: 'user-1',
    exerciseId: 'ex-1',
    assignmentId: null,
    enrollmentId: null,
    templateCode,
    targetLanguage: 'no',
    difficultyLevel: 'A1',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    status: 'IN_PROGRESS',
    score: null,
    passed: null,
    timeSpentSeconds: 0,
    submittedAnswer: null,
    validationDetails,
    feedback: null,
    answerHash: null,
    revisionCount: 0,
    answersRevealed: false,
    selfChecksUsed: 0,
    startedAt: new Date(),
    submittedAt: null,
    scoredAt: null,
    reviewedByUserId: null,
    reviewedAt: null,
    reviewComment: null,
    reviewDecisions: null,
    schoolId: null,
    containerId: null,
    groupId: null,
    exercisePath: null,
    reviewClaimedBy: null,
    reviewClaimedAt: null,
    previousAttemptId: null,
    autoPassedItems: null,
    totalItems: null,
    answeredQuestions,
    checkedRows,
  } as any);

describe('StartAttemptHandler', () => {
  it('returns ALREADY_IN_PROGRESS when an in-progress attempt exists', async () => {
    const repo = makeRepo();
    const existing = Attempt.reconstitute({
      id: 'attempt-existing',
      userId: 'user-1',
      exerciseId: 'ex-1',
      assignmentId: null,
      enrollmentId: null,
      templateCode: 'multiple_choice',
      targetLanguage: 'no',
      difficultyLevel: 'A1',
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
      answersRevealed: false,
      selfChecksUsed: 0,
      startedAt: new Date(),
      submittedAt: null,
      scoredAt: null,
      reviewedByUserId: null,
      reviewedAt: null,
      reviewComment: null,
      reviewDecisions: null,
      schoolId: null,
      containerId: null,
      groupId: null,
      exercisePath: null,
      reviewClaimedBy: null,
      reviewClaimedAt: null,
      previousAttemptId: null,
      autoPassedItems: null,
      totalItems: null,
    });
    repo.findInProgress.mockResolvedValue(existing);

    const handler = makeHandler(repo, makeContentClient(), makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    const err = result.error as { code: string; attemptId: string };
    expect(err.code).toBe('ALREADY_IN_PROGRESS');
    expect(err.attemptId).toBe('attempt-existing');
  });

  // Plan 51 §8 Q6: a `short_answer` answer is final, so the attempt holding it is
  // resumed rather than reported as a conflict the caller resolves by abandoning it.
  it('resumes an open attempt that already holds answers, with what was answered', async () => {
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(
      inProgress([
        { questionId: 'q1', text: 'I tre år.', verdict: 'pass', answeredAt: new Date() },
        { questionId: 'q2', text: 'Vet ikke.', verdict: 'fail', answeredAt: new Date() },
      ]),
    );

    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(
      Result.ok(
        makeExerciseDef({
          templateCode: 'short_answer',
          content: { instruction: '', questions: [{ id: 'q1', kind: 'reading', passage: '', prompt: 'Hvor lenge?' }] },
          expectedAnswers: { questions: {} },
        }),
      ),
    );

    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.isOk).toBe(true);
    expect(result.value.attemptId).toBe('attempt-open');
    expect(result.value.answeredQuestions).toEqual([
      { questionId: 'q1', text: 'I tre år.', verdict: 'pass' },
      { questionId: 'q2', text: 'Vet ikke.', verdict: 'fail' },
    ]);
    // Resumed, not restarted: no second row, and no second `attempt.started` event.
    expect(repo.save).not.toHaveBeenCalled();
  });

  // Plan 52 §3.3, and a sharper case than the one above: a `sentence_schema` sentence is
  // not final, but a revealed one is. Starting over would erase the reveal, and revealing
  // every sentence and then reloading would be the cheapest route to a full score.
  it('resumes an open attempt that holds checked sentences, boards and all', async () => {
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(
      inProgress([], 'sentence_schema', [
        {
          rowId: 'r1',
          attempts: 3,
          placement: { 'f-sub': ['c1'] },
          solved: false,
          revealed: true,
          checkedAt: new Date(),
        },
      ]),
    );

    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(
      Result.ok(
        makeExerciseDef({
          templateCode: 'sentence_schema',
          content: { instruction: '', clauses: ['sub'], schema: { sub: [] }, rows: [], settings: {} },
          expectedAnswers: { rows: {} },
        }),
      ),
    );

    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.value.attemptId).toBe('attempt-open');
    expect(result.value.checkedRows).toEqual([
      { rowId: 'r1', attempts: 3, placement: { 'f-sub': ['c1'] }, solved: false, revealed: true },
    ]);
    expect(repo.save).not.toHaveBeenCalled();
  });

  /*
    Plan 67, §8 caveat 7. A `highlight_in_text` attempt stays open while its questions are
    checked one per submit, and what they left behind is in its own details: a reload must
    hand the same attempt back with that record, not start every question over.
  */
  it('resumes a highlight_in_text attempt with a question checked, and its states', async () => {
    const states = [
      { questionId: 'q1', checks: 2, firstScore: 0.5, firstPassed: false, passed: true, revealed: false, closed: true },
      { questionId: 'q2', checks: 0, firstScore: null, firstPassed: null, passed: false, revealed: false, closed: false },
    ];
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(
      inProgress([], 'highlight_in_text', [], { questionId: 'q1', cells: [], questions: states }),
    );
    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(
      Result.ok(
        makeExerciseDef({
          templateCode: 'highlight_in_text',
          content: { title: 'T', instruction: '', text: 'Vi reiste.', questions: [{ id: 'q1', prompt: 'P', unit: 'word' }] },
          expectedAnswers: { questions: { q1: { spans: [{ id: 's', start: 3, end: 9, why: '' }] } }, orphans: [] },
        }),
      ),
    );

    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.value.attemptId).toBe('attempt-open');
    expect(result.value.questionStates).toEqual(states);
    expect(repo.save).not.toHaveBeenCalled();
  });

  /*
    Plan 68 §3.4: `dictation` on the same terms, and its states carry the last checked text
    a reload puts back in the field.
  */
  it('resumes a dictation attempt with a segment checked, and its states', async () => {
    const states = [
      {
        segmentId: 'a',
        checks: 1,
        firstScore: 0.5,
        firstPassed: false,
        passed: false,
        revealed: false,
        closed: false,
        lastText: 'paa sjøkkenet',
        lastCheckAt: 1000,
        first: null,
        last: null,
        key: null,
        transcriptSlice: null,
      },
    ];
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(inProgress([], 'dictation', [], { segmentId: 'a', ops: [], segments: states }));
    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(
      Result.ok(makeExerciseDef({ templateCode: 'dictation', content: {}, expectedAnswers: {} })),
    );

    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.value.attemptId).toBe('attempt-open');
    expect(result.value.segmentStates).toEqual(states);
    expect(result.value.questionStates).toEqual([]);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('still reports a conflict for a highlight_in_text attempt nobody has checked anything in', async () => {
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(inProgress([], 'highlight_in_text'));

    const handler = makeHandler(repo, makeContentClient(), makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect((result.error as { code: string }).code).toBe('ALREADY_IN_PROGRESS');
  });

  it('still reports a conflict for an open attempt holding nothing', async () => {
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(inProgress([], 'multiple_choice'));

    const handler = makeHandler(repo, makeContentClient(), makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect((result.error as { code: string }).code).toBe('ALREADY_IN_PROGRESS');
  });

  /*
    Two tabs starting the same exercise at the same moment both abandon the stale attempt
    and both start a fresh one; the loser is told about an attempt it never opened. It can
    submit into that attempt, but it cannot draw the board — the projection is dealt here
    and seeded by the attempt's id — so it asks for that attempt by name.
  */
  it('hands back an empty open attempt when the caller names it', async () => {
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(inProgress([], 'multiple_choice_group'));

    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(
      Result.ok(
        makeExerciseDef({
          templateCode: 'multiple_choice_group',
          content: { instruction: '', columns: [], rows: [], settings: {} },
          expectedAnswers: { rows: {} },
        }),
      ),
    );

    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
    const result = await handler.execute(
      new StartAttemptCommand('user-1', 'ex-1', 'no', null, null, 'PRACTICE', 'attempt-open'),
    );

    expect(result.isOk).toBe(true);
    expect(result.value.attemptId).toBe('attempt-open');
    // Joined, not restarted: no second row and no second `attempt.started` event.
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('ignores a named attempt that is not the one in progress', async () => {
    const repo = makeRepo();
    repo.findInProgress.mockResolvedValue(inProgress([], 'multiple_choice'));

    const handler = makeHandler(repo, makeContentClient(), makeOrganizationClient(), makePublisher());
    const result = await handler.execute(
      new StartAttemptCommand('user-1', 'ex-1', 'no', null, null, 'PRACTICE', 'attempt-someone-elses'),
    );

    expect(result.isFail).toBe(true);
    expect((result.error as { code: string }).code).toBe('ALREADY_IN_PROGRESS');
  });

  it('returns ContentClientError when exercise is not found', async () => {
    const repo = makeRepo();

    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(
      Result.fail(new ContentClientError(404, 'Not found')),
    );

    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(ContentClientError);
    expect((result.error as ContentClientError).statusCode).toBe(404);
  });

  it('creates and saves an attempt on success, publishes AttemptStartedEvent', async () => {
    const repo = makeRepo();

    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));

    const publisher = makePublisher();
    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), publisher);
    const result = await handler.execute(cmd);

    expect(result.isOk).toBe(true);
    expect(result.value.templateCode).toBe('multiple_choice');
    expect(result.value.targetLanguage).toBe('no');
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(publisher.publish).toHaveBeenCalledWith(
      'exercise.attempt.started',
      expect.objectContaining({ userId: 'user-1', exerciseId: 'ex-1' }),
    );
  });

  it('merges template defaultCheckSettings with exercise answerCheckSettings', async () => {
    const repo = makeRepo();

    const contentClient = makeContentClient();
    contentClient.getExerciseForAttempt.mockResolvedValue(
      Result.ok({
        ...makeExerciseDef({ answerCheckSettings: { passingThreshold: 80 } }),
        template: {
          code: 'multiple_choice',
          contentSchema: {},
          answerSchema: {},
          defaultCheckSettings: { allow_partial_credit: true },
          supportedLanguages: null,
        },
        instruction: null,
      }),
    );

    const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
    const result = await handler.execute(cmd);

    expect(result.isOk).toBe(true);
    expect(result.value.checkSettings).toMatchObject({
      allow_partial_credit: true,
      passingThreshold: 80,
    });
  });

  describe('review context snapshot (plan 44 §44.4)', () => {
    it('stamps school, course, group and exercise path onto the saved attempt', async () => {
      const repo = makeRepo();
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));
      contentClient.getExercisePlacement.mockResolvedValue(Result.ok(makePlacement()));

      const organizationClient = makeOrganizationClient();
      organizationClient.resolveLearnerReviewContext.mockResolvedValue(
        Result.ok({ schoolId: 'school-1', groupId: 'group-1', groupName: 'A2 Kveld' }),
      );

      const handler = makeHandler(repo, contentClient, organizationClient, makePublisher());
      await handler.execute(cmd);

      expect(organizationClient.resolveLearnerReviewContext).toHaveBeenCalledWith('user-1', {
        courseId: 'course-1',
        preferredSchoolId: 'school-1',
        preferredTeacherId: 'author-1',
      });
      const saved = repo.save.mock.calls[0]![0];
      expect(saved.schoolId).toBe('school-1');
      expect(saved.containerId).toBe('course-1');
      expect(saved.groupId).toBe('group-1');
      expect(saved.exercisePath).toEqual({
        course: 'Ny i Norge A2',
        module: 'Leksjon 7',
        exercise: 'Perfektum',
        moduleId: 'module-1',
      });
    });

    // The learner's workspace does not depend on the content: plan 59 §3 phase 3.2.
    it('keeps the learner workspace when the course belongs to no school', async () => {
      const repo = makeRepo();
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));
      contentClient.getExercisePlacement.mockResolvedValue(
        Result.ok(makePlacement({ ownerSchoolId: null })),
      );

      const organizationClient = makeOrganizationClient();
      const handler = makeHandler(repo, contentClient, organizationClient, makePublisher());
      await handler.execute(cmd);

      expect(organizationClient.resolveLearnerReviewContext).toHaveBeenCalledWith('user-1', {
        courseId: 'course-1',
        preferredSchoolId: null,
        preferredTeacherId: 'author-1',
      });
      const saved = repo.save.mock.calls[0]![0];
      expect(saved.schoolId).toBe('school-1');
      expect(saved.groupId).toBe('group-1');
    });

    it('still places the learner when the placement lookup fails', async () => {
      const repo = makeRepo();
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));
      contentClient.getExercisePlacement.mockResolvedValue(
        Result.fail(new ContentClientError(404, 'Not placed')),
      );

      const organizationClient = makeOrganizationClient();
      const handler = makeHandler(repo, contentClient, organizationClient, makePublisher());
      const result = await handler.execute(cmd);

      expect(result.isOk).toBe(true);
      const saved = repo.save.mock.calls[0]![0];
      expect(saved.schoolId).toBe('school-1');
      expect(saved.groupId).toBe('group-1');
      expect(saved.containerId).toBeNull();
      expect(saved.exercisePath).toBeNull();
    });

    it('falls back to the content school when the learner belongs nowhere', async () => {
      const repo = makeRepo();
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));

      const organizationClient = makeOrganizationClient();
      organizationClient.resolveLearnerReviewContext.mockResolvedValue(
        Result.ok({ schoolId: null, groupId: null, groupName: null }),
      );

      const handler = makeHandler(repo, contentClient, organizationClient, makePublisher());
      await handler.execute(cmd);

      const saved = repo.save.mock.calls[0]![0];
      expect(saved.schoolId).toBe('school-1');
      expect(saved.groupId).toBeNull();
    });

    it('starts the attempt with null context when nothing knows where it belongs', async () => {
      const repo = makeRepo();
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));
      contentClient.getExercisePlacement.mockResolvedValue(
        Result.ok(makePlacement({ ownerSchoolId: null })),
      );

      const organizationClient = makeOrganizationClient();
      organizationClient.resolveLearnerReviewContext.mockResolvedValue(
        Result.ok({ schoolId: null, groupId: null, groupName: null }),
      );

      const handler = makeHandler(repo, contentClient, organizationClient, makePublisher());
      const result = await handler.execute(cmd);

      expect(result.isOk).toBe(true);
      const saved = repo.save.mock.calls[0]![0];
      expect(saved.schoolId).toBeNull();
      expect(saved.groupId).toBeNull();
    });

    it('starts the attempt with a null group when context resolution fails', async () => {
      const repo = makeRepo();
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));

      const organizationClient = makeOrganizationClient();
      organizationClient.resolveLearnerReviewContext.mockResolvedValue(
        Result.fail(new OrganizationClientError(500, 'unreachable')),
      );

      const handler = makeHandler(repo, contentClient, organizationClient, makePublisher());
      const result = await handler.execute(cmd);

      expect(result.isOk).toBe(true);
      const saved = repo.save.mock.calls[0]![0];
      expect(saved.schoolId).toBe('school-1');
      expect(saved.groupId).toBeNull();
    });

    it('numbers the attempt 2 and links it to the previous one after a RETURNED verdict', async () => {
      const repo = makeRepo();
      repo.findLatestReturned.mockResolvedValue(returnedAttempt(0));

      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));

      const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
      await handler.execute(cmd);

      const saved = repo.save.mock.calls[0]![0];
      expect(saved.previousAttemptId).toBe('attempt-prev');
      // attemptNo (DATA_MODEL.md §1) = revisionCount + 1 → this is the 2nd try.
      expect(saved.revisionCount).toBe(1);
    });

    it('starts a first attempt with revisionCount 0 and no previousAttemptId', async () => {
      const repo = makeRepo();
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(makeExerciseDef()));

      const handler = makeHandler(repo, contentClient, makeOrganizationClient(), makePublisher());
      await handler.execute(cmd);

      const saved = repo.save.mock.calls[0]![0];
      expect(saved.previousAttemptId).toBeNull();
      expect(saved.revisionCount).toBe(0);
    });
  });

  /*
    Plan 56 §3.3, and the reason it is repeated here. A PRACTICE envelope arrives from
    content-service unprojected — the key is needed to project it — so this handler is the
    last hand the document passes through before a learner sees it. Everywhere else the
    transcript of a listening exercise is withheld; without this step every practice
    attempt would hand it over.
  */
  describe('the transcript of a listening exercise', () => {
    const listening = (transcriptWhen: string) =>
      makeExerciseDef({
        templateCode: 'multiple_choice',
        content: {
          question: 'Hva feiler det Kari?',
          options: [{ id: 'o1', text: 'Vondt i halsen' }, { id: 'o2', text: 'Vondt i hodet' }],
          audio: {
            enabled: true,
            source: 'asset',
            assetId: 'asset-1',
            title: 'Dialog',
            transcript: 'Hei, jeg har vondt i halsen.',
            translation: 'Hi, my throat hurts.',
            settings: { transcriptWhen },
          },
        },
        expectedAnswers: { correct_option_ids: ['o1'] },
      });

    const startWith = async (def: ReturnType<typeof makeExerciseDef>) => {
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(Result.ok(def));
      const handler = makeHandler(makeRepo(), contentClient, makeOrganizationClient(), makePublisher());
      return handler.execute(
        new StartAttemptCommand('user-1', 'ex-1', 'no', null, null, 'PRACTICE'),
      );
    };

    it('is withheld from the document the learner is dealt', async () => {
      const result = await startWith(listening('after'));

      expect(result.isOk).toBe(true);
      const audio = (result.value.exerciseContent as { audio: Record<string, unknown> }).audio;
      expect(audio.transcript).toBe('');
      // What the runner needs in order to play the clip is still there.
      expect(audio.assetId).toBe('asset-1');
    });

    it('travels when the teacher made it the accommodation path', async () => {
      const result = await startWith(listening('always'));

      const audio = (result.value.exerciseContent as { audio: Record<string, unknown> }).audio;
      expect(audio.transcript).toBe('Hei, jeg har vondt i halsen.');
    });
  });


  // Plan 91, 1.8-142: the learner reopened the exercise after handing it in, the teacher then
  // returned the hand-in, and the redo goes through the attempt that was already open.
  describe('an open attempt resumed after the return it answers', () => {
    const answered = () =>
      inProgress([{ questionId: 'q1', text: 'I tre år.', verdict: 'pass', answeredAt: new Date() }]);
    const contentWith = () => {
      const contentClient = makeContentClient();
      contentClient.getExerciseForAttempt.mockResolvedValue(
        Result.ok(
          makeExerciseDef({
            templateCode: 'short_answer',
            content: { instruction: '', questions: [{ id: 'q1', kind: 'reading', passage: '', prompt: 'Hvor lenge?' }] },
            expectedAnswers: { questions: {} },
          }),
        ),
      );
      return contentClient;
    };

    it('is linked to the returned work as the next try, on the row alone', async () => {
      const repo = makeRepo();
      repo.findInProgress.mockResolvedValue(answered());
      repo.findLatestReturned.mockResolvedValue({ id: 'attempt-returned', revisionCount: 1 } as any);

      const handler = makeHandler(repo, contentWith(), makeOrganizationClient(), makePublisher());
      const result = await handler.execute(cmd);

      expect(result.isOk).toBe(true);
      expect(repo.findLatestReturned).toHaveBeenCalledWith('user-1', 'ex-1');
      expect(repo.linkToReturned).toHaveBeenCalledWith('attempt-open', 'attempt-returned', 2);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('writes nothing when there is no return to follow', async () => {
      const repo = makeRepo();
      repo.findInProgress.mockResolvedValue(answered());

      const handler = makeHandler(repo, contentWith(), makeOrganizationClient(), makePublisher());
      expect((await handler.execute(cmd)).isOk).toBe(true);
      expect(repo.linkToReturned).not.toHaveBeenCalled();
    });
  });
});
