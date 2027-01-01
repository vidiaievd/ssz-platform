import { jest } from '@jest/globals';
import { GetUnitContentsHandler } from '../../../../../src/modules/progress/application/queries/get-unit-contents.handler.js';
import { GetUnitContentsQuery } from '../../../../../src/modules/progress/application/queries/get-unit-contents.query.js';
import type { IProgressRepository } from '../../../../../src/modules/progress/domain/repositories/progress.repository.interface.js';
import type {
  IContentClient,
  ModuleReaderStructureRef,
} from '../../../../../src/shared/application/ports/content-client.port.js';
import { ContentClientError } from '../../../../../src/shared/application/ports/content-client.port.js';
import { ContentRef } from '../../../../../src/shared/domain/value-objects/content-ref.js';
import { Result } from '../../../../../src/shared/kernel/result.js';
import { UserProgress } from '../../../../../src/modules/progress/domain/entities/user-progress.entity.js';
import type { IEnrollmentRepository } from '../../../../../src/modules/enrollments/domain/repositories/enrollment.repository.interface.js';
import type { IAssignmentRepository } from '../../../../../src/modules/assignments/domain/repositories/assignment.repository.interface.js';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';

const USER_ID = 'c3254eb9-3fb3-4559-9dbf-2cea12f40ed5';
const MODULE_ID = 'e6b1e9f0-1234-4a12-9abc-0987654321ab';
const SECTION_ID = 'section-1';
const LESSON_ID = '11111111-1111-4111-8111-111111111111';
const VOCAB_ID = '22222222-2222-4222-8222-222222222222';
const EXERCISE_ID = '33333333-3333-4333-8333-333333333333';

function makeStructure(): ModuleReaderStructureRef {
  return {
    moduleId: MODULE_ID,
    moduleTitle: 'Leksjon 17',
    sections: [
      {
        id: SECTION_ID,
        title: 'Reading',
        position: 0,
        items: [
          {
            id: 'item-lesson',
            ref: ContentRef.fromPersistence('LESSON', LESSON_ID),
            title: 'Å bo i Norge',
            templateCode: null,
            position: 0,
            lessonKind: 'text',
            durationMinutes: 6,
            xpReward: 10,
          },
          {
            id: 'item-vocab',
            ref: ContentRef.fromPersistence('VOCABULARY_LIST', VOCAB_ID),
            title: 'Bolig-ord',
            templateCode: null,
            position: 1,
            lessonKind: null,
            durationMinutes: null,
            xpReward: null,
          },
        ],
      },
    ],
    ungroupedItems: [
      {
        id: 'item-exercise',
        ref: ContentRef.fromPersistence('EXERCISE', EXERCISE_ID),
        title: null,
        templateCode: 'multiple_choice',
        position: 2,
        lessonKind: null,
        durationMinutes: null,
        xpReward: null,
      },
    ],
  };
}

const COURSE_ID = '44444444-4444-4444-8444-444444444444';

function makeHandler(overrides: Partial<{
  progressRows: UserProgress[];
  structure: ModuleReaderStructureRef;
  visible: boolean;
  visibilityError: ContentClientError;
  enrolledIn: string[];
  assignedContentIds: string[];
  courseModules: Record<string, string[]>;
}> = {}) {
  const progressRepo = {
    findByUserAndContentIds: jest.fn<() => Promise<UserProgress[]>>()
      .mockResolvedValue(overrides.progressRows ?? []),
  } as unknown as IProgressRepository;

  const contentClient = {
    getModuleReaderStructure: jest.fn<() => Promise<Result<ModuleReaderStructureRef, ContentClientError>>>()
      .mockResolvedValue(Result.ok(overrides.structure ?? makeStructure())),
    checkVisibilityForUser: jest.fn<() => Promise<Result<unknown, ContentClientError>>>()
      .mockResolvedValue(
        overrides.visibilityError
          ? Result.fail(overrides.visibilityError)
          : Result.ok({ isVisible: overrides.visible ?? true, title: null }),
      ),
    getCourseLeafItems: jest.fn(async (courseId: string) =>
      Result.ok((overrides.courseModules?.[courseId] ?? []).map((moduleId) => ({
        ref: ContentRef.fromPersistence('LESSON', LESSON_ID),
        moduleId,
        isRequired: true,
      })))),
  } as unknown as IContentClient;

  const enrollmentRepo = {
    findByUser: jest.fn(async () => (overrides.enrolledIn ?? []).map((containerId) => ({ containerId }))),
  } as unknown as IEnrollmentRepository;

  const assignmentRepo = {
    findByAssignee: jest.fn(async () => (overrides.assignedContentIds ?? []).map((id) => ({
      deletedAt: null,
      contentRef: ContentRef.fromPersistence('CONTAINER', id),
    }))),
  } as unknown as IAssignmentRepository;

  return {
    handler: new GetUnitContentsHandler(progressRepo, contentClient, enrollmentRepo, assignmentRepo),
    progressRepo,
    contentClient,
  };
}

describe('GetUnitContentsHandler', () => {
  it('marks every item available when nothing is completed (no within-module lock)', async () => {
    const { handler } = makeHandler();

    const result = await handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID));

    expect(result.sections[0].items.map((i) => i.status)).toEqual(['available', 'available']);
    expect(result.ungroupedItems[0].status).toBe('available');
    expect(result.sections[0].items[0].xpReward).toBe(10);
    expect(result.sections[0].items[1].xpReward).toBeNull();
  });

  it('passes an untitled exercise on without a title, with its template (1.8-72)', async () => {
    const { handler } = makeHandler();

    const result = await handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID));

    expect(result.ungroupedItems[0]).toMatchObject({ title: null, templateCode: 'multiple_choice' });
    expect(result.sections[0].items[0]).toMatchObject({ title: 'Å bo i Norge', templateCode: null });
  });

  it('marks a completed item as completed while the rest stay available', async () => {
    const completedLesson = UserProgress.reconstitute({
      id: 'p1',
      userId: USER_ID,
      contentType: 'LESSON',
      contentId: LESSON_ID,
      status: 'COMPLETED',
      attemptsCount: 1,
      lastAttemptAt: new Date(),
      timeSpentSeconds: 60,
      score: null,
      completedAt: new Date(),
      needsReviewSince: null,
      reviewResolvedAt: null,
      completedByAi: false,
    });

    const { handler } = makeHandler({ progressRows: [completedLesson] });

    const result = await handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID));

    expect(result.sections[0].items.map((i) => i.status)).toEqual(['completed', 'available']);
    expect(result.ungroupedItems[0].status).toBe('available');
  });

  it('surfaces IN_PROGRESS as in_progress', async () => {
    const inProgress = UserProgress.reconstitute({
      id: 'p1',
      userId: USER_ID,
      contentType: 'LESSON',
      contentId: LESSON_ID,
      status: 'IN_PROGRESS',
      attemptsCount: 1,
      lastAttemptAt: new Date(),
      timeSpentSeconds: 60,
      score: null,
      completedAt: null,
      needsReviewSince: null,
      reviewResolvedAt: null,
      completedByAi: false,
    });

    const { handler } = makeHandler({ progressRows: [inProgress] });

    const result = await handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID));

    expect(result.sections[0].items[0].status).toBe('in_progress');
    expect(result.sections[0].items[1].status).toBe('available');
  });

  it('gives the last score of work handed in and not passed, and of nothing else (plan 903)', async () => {
    const row = (contentId: string, status: string, attemptsCount: number, score: number | null) =>
      UserProgress.reconstitute({
        id: contentId,
        userId: USER_ID,
        contentType: 'EXERCISE',
        contentId,
        status: status as never,
        attemptsCount,
        lastAttemptAt: new Date(),
        timeSpentSeconds: 60,
        score,
        completedAt: null,
        needsReviewSince: null,
        reviewResolvedAt: null,
        completedByAi: false,
      });
    const scoreOf = async (status: string, attempts: number, score: number | null) => {
      const { handler } = makeHandler({ progressRows: [row(EXERCISE_ID, status, attempts, score)] });
      const result = await handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID));
      return result.ungroupedItems[0].lastScore;
    };

    expect(await scoreOf('IN_PROGRESS', 1, 60)).toBe(60);
    expect(await scoreOf('IN_PROGRESS', 1, 0)).toBe(0);
    expect(await scoreOf('IN_PROGRESS', 0, null)).toBeNull();
    expect(await scoreOf('COMPLETED', 2, 90)).toBeNull();
  });

  it('throws BadRequestException when the content client fails', async () => {
    const { handler, contentClient } = makeHandler();
    (contentClient.getModuleReaderStructure as jest.Mock<() => Promise<unknown>>).mockResolvedValue(
      Result.fail(new ContentClientError('module not found', 404)),
    );

    await expect(handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID))).rejects.toThrow(
      'Cannot fetch unit structure',
    );
  });

  // Plan 91, 1.8-22: the table of contents names a module's lessons and exercises.
  describe('who may read it', () => {
    it('someone content does not let see the module, not studying it here, gets 404', async () => {
      const { handler, contentClient } = makeHandler({ visible: false, enrolledIn: [COURSE_ID] });

      await expect(handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID))).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(contentClient.getModuleReaderStructure).not.toHaveBeenCalled();
    });

    it('a learner of a course that holds the module reads it, even where content shows it to the owner only', async () => {
      const { handler } = makeHandler({ visible: false, enrolledIn: [COURSE_ID], courseModules: { [COURSE_ID]: [MODULE_ID] } });

      await expect(handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID))).resolves.toMatchObject({ moduleId: MODULE_ID });
    });

    it('a learner enrolled in the module itself reads it without asking content', async () => {
      const { handler, contentClient } = makeHandler({ visible: false, enrolledIn: [MODULE_ID] });

      await expect(handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID))).resolves.toMatchObject({ moduleId: MODULE_ID });
      expect(contentClient.checkVisibilityForUser).not.toHaveBeenCalled();
    });

    it('a learner given the module as an assignment reads it', async () => {
      const { handler } = makeHandler({ visible: false, assignedContentIds: [MODULE_ID] });

      await expect(handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID))).resolves.toMatchObject({ moduleId: MODULE_ID });
    });

    it('a module content does not know is 404', async () => {
      const { handler } = makeHandler({ visibilityError: new ContentClientError('not found', 404) });

      await expect(handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('content unreachable is 503, never an open door', async () => {
      const { handler } = makeHandler({ visibilityError: new ContentClientError('down') });

      await expect(handler.execute(new GetUnitContentsQuery(USER_ID, MODULE_ID))).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});
