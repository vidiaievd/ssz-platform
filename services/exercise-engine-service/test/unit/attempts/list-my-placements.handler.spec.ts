import { jest } from '@jest/globals';
import { ListMyPlacementsHandler } from '../../../src/modules/attempts/application/queries/list-my-placements/list-my-placements.handler.js';
import { ListMyPlacementsQuery } from '../../../src/modules/attempts/application/queries/list-my-placements/list-my-placements.query.js';
import {
  Attempt,
  type AttemptPersistenceProps,
} from '../../../src/modules/attempts/domain/entities/attempt.entity.js';
import type { IAttemptRepository } from '../../../src/modules/attempts/domain/repositories/attempt.repository.js';
import {
  ContentClientError,
  type IContentClient,
} from '../../../src/shared/application/ports/content-client.port.js';
import { Result } from '../../../src/shared/kernel/result.js';

const USER = 'student-1';
const SCORED_AT = new Date('2026-10-27T18:00:00Z');

function attempt(props: Partial<AttemptPersistenceProps> = {}): Attempt {
  return Attempt.reconstitute({
    id: 'att-1',
    userId: USER,
    exerciseId: 'ex-1',
    assignmentId: null,
    enrollmentId: null,
    templateCode: 'word_bank_gap_fill',
    targetLanguage: 'nb',
    difficultyLevel: 'A2',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    status: 'SCORED',
    score: 40,
    passed: false,
    timeSpentSeconds: 60,
    // Present only to prove the result never carries it.
    submittedAnswer: { answers: [{ itemId: 'i1', text: 'the actual answer' }] },
    validationDetails: { reference: 'do not leak me' },
    feedback: null,
    answerHash: 'hash',
    revisionCount: 0,
    recheckCount: 0,
    answersRevealed: false,
    selfChecksUsed: 0,
    startedAt: new Date('2026-10-27T17:58:00Z'),
    submittedAt: SCORED_AT,
    scoredAt: SCORED_AT,
    reviewedByUserId: null,
    reviewedAt: null,
    reviewComment: null,
    reviewDecisions: null,
    schoolId: null,
    containerId: 'course-1',
    groupId: null,
    exercisePath: { course: 'Ny i Norge — A2', module: 'Leksjon 19', exercise: 'Familien', moduleId: 'module-1' },
    reviewClaimedBy: null,
    reviewClaimedAt: null,
    previousAttemptId: null,
    autoPassedItems: null,
    totalItems: null,
    ...props,
  });
}

function placement(props: Record<string, unknown> = {}) {
  return {
    containerId: 'course-1',
    containerTitle: 'C',
    moduleId: null,
    moduleTitle: 'M',
    exerciseTitle: null,
    ownTitle: null,
    ownerSchoolId: null,
    ownerUserId: null,
    ...props,
  };
}

function makeHandler(attempts: Attempt[], placement?: Result<any, ContentClientError>) {
  const findLatestInCourse = jest
    .fn<IAttemptRepository['findLatestInCourse']>()
    .mockResolvedValue(attempts);
  const getExercisePlacement = jest
    .fn<IContentClient['getExercisePlacement']>()
    .mockResolvedValue(placement ?? Result.fail(new ContentClientError(404, 'not found')));
  const handler = new ListMyPlacementsHandler(
    { findLatestInCourse } as unknown as IAttemptRepository,
    { getExercisePlacement } as unknown as IContentClient,
  );
  return { handler, findLatestInCourse, getExercisePlacement };
}

// Platform plan 91, 1.8-75: the phone opens an exercise card of its review queue in the runner.
describe('ListMyPlacementsHandler', () => {
  it('places each exercise by the learner\'s latest attempt in a course, field by field', async () => {
    const { handler, findLatestInCourse, getExercisePlacement } = makeHandler(
      [attempt()],
      Result.ok(placement({ moduleId: 'module-elsewhere', ownTitle: 'Familien' })),
    );

    const result = await handler.execute(new ListMyPlacementsQuery(USER, ['ex-1', 'ex-never']));

    expect(findLatestInCourse).toHaveBeenCalledWith(USER, ['ex-1', 'ex-never']);
    expect(getExercisePlacement).toHaveBeenCalledWith('ex-1');
    expect(result).toEqual({
      items: [
        {
          exerciseId: 'ex-1',
          courseId: 'course-1',
          unitId: 'module-1',
          unitTitle: 'Leksjon 19',
          exerciseTitle: 'Familien',
          templateCode: 'word_bank_gap_fill',
        },
      ],
    });
    const json = JSON.stringify(result);
    expect(json).not.toContain('actual answer');
    expect(json).not.toContain('do not leak me');
    expect(json).not.toContain('"score"');
  });

  it('asks content for the unit of an attempt older than the snapshot', async () => {
    const old = attempt({ exercisePath: { course: 'C', module: 'M', exercise: null } });
    const { handler, getExercisePlacement } = makeHandler(
      [old],
      Result.ok(placement({ moduleId: 'module-7' })),
    );

    const result = await handler.execute(new ListMyPlacementsQuery(USER, ['ex-1']));

    expect(getExercisePlacement).toHaveBeenCalledWith('ex-1');
    expect(result.items[0]).toMatchObject({ unitId: 'module-7', unitTitle: 'M', exerciseTitle: null });
  });

  it('leaves the unit and the title null when content cannot place the exercise', async () => {
    const { handler } = makeHandler([attempt({ exercisePath: null })]);

    const result = await handler.execute(new ListMyPlacementsQuery(USER, ['ex-1']));

    expect(result.items[0]).toMatchObject({ unitId: null, exerciseTitle: null });
  });

  // 1.8-76: the snapshot's `exercise` is the instruction's first line — never a list's name.
  it("names the exercise by the author's live title, never by the snapshot's instruction", async () => {
    const snapshotted = attempt({
      exercisePath: { course: 'C', module: 'M', exercise: 'Ответьте на вопросы по тексту 1A.', moduleId: 'module-1' },
    });
    const titled = makeHandler([snapshotted], Result.ok(placement({ ownTitle: 'Husker du teksten? — 1A' })));
    expect((await titled.handler.execute(new ListMyPlacementsQuery(USER, ['ex-1']))).items[0].exerciseTitle).toBe(
      'Husker du teksten? — 1A',
    );

    const untitled = makeHandler([snapshotted], Result.ok(placement({ ownTitle: null })));
    expect((await untitled.handler.execute(new ListMyPlacementsQuery(USER, ['ex-1']))).items[0]).toMatchObject({
      exerciseTitle: null,
      templateCode: 'word_bank_gap_fill',
    });
  });

  it('reads a content-service older than ownTitle as untitled', async () => {
    const { ownTitle: _drop, ...old } = placement({ exerciseTitle: 'Instruksjon' });
    const { handler } = makeHandler([attempt()], Result.ok(old));

    expect((await handler.execute(new ListMyPlacementsQuery(USER, ['ex-1']))).items[0].exerciseTitle).toBeNull();
  });

  it('asks the store nothing for no ids', async () => {
    const { handler, findLatestInCourse } = makeHandler([]);

    expect(await handler.execute(new ListMyPlacementsQuery(USER, []))).toEqual({ items: [] });
    expect(findLatestInCourse).not.toHaveBeenCalled();
  });
});
