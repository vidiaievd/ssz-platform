import { LinkLessonExerciseHandler } from './link-lesson-exercise.handler.js';
import { LinkLessonExerciseCommand } from './link-lesson-exercise.command.js';
import { UnlinkLessonExerciseHandler } from '../unlink-lesson-exercise/unlink-lesson-exercise.handler.js';
import { UnlinkLessonExerciseCommand } from '../unlink-lesson-exercise/unlink-lesson-exercise.command.js';
import { LessonDomainError } from '../../../domain/exceptions/lesson-domain.exceptions.js';

const LESSON = { deletedAt: null, ownerSchoolId: 'school-1' };
const EXERCISE = { deletedAt: null };

function link(lesson: unknown, exercise: unknown) {
  const save = jest.fn();
  const handler = new LinkLessonExerciseHandler(
    { findById: () => Promise.resolve(lesson) } as never,
    { findById: () => Promise.resolve(exercise) } as never,
    { save } as never,
  );
  return {
    save,
    run: () => handler.execute(new LinkLessonExerciseCommand('author', 'lesson-1', 'exercise-1')),
  };
}

describe('LinkLessonExerciseHandler (plan 101, step 36)', () => {
  it('writes the text as the source, under the school of the text', async () => {
    const { run, save } = link(LESSON, EXERCISE);
    expect((await run()).isOk).toBe(true);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceType: 'lesson',
        sourceId: 'lesson-1',
        relationKind: 'practiced_by',
        targetType: 'exercise',
        targetId: 'exercise-1',
        ownerSchoolId: 'school-1',
      }),
    );
  });

  it.each([
    [
      'the text',
      { ...LESSON, deletedAt: new Date() },
      EXERCISE,
      LessonDomainError.LESSON_NOT_FOUND,
    ],
    ['the exercise', LESSON, null, LessonDomainError.EXERCISE_NOT_FOUND],
  ])('refuses when %s is gone', async (_name, lesson, exercise, error) => {
    const { run, save } = link(lesson, exercise);
    expect((await run()).error).toBe(error);
    expect(save).not.toHaveBeenCalled();
  });
});

describe('UnlinkLessonExerciseHandler', () => {
  it.each([
    ['deletes the link', { id: 'edge-1' }, 1],
    ['does nothing without one', null, 0],
  ])('%s', async (_name, edge, times) => {
    const remove = jest.fn();
    const handler = new UnlinkLessonExerciseHandler({
      findExact: () => Promise.resolve(edge),
      delete: remove,
    } as never);
    await handler.execute(new UnlinkLessonExerciseCommand('lesson-1', 'exercise-1'));
    expect(remove).toHaveBeenCalledTimes(times);
  });
});
