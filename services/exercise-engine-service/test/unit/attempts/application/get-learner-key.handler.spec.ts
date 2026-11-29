import { jest } from '@jest/globals';
import { GetLearnerKeyHandler } from '../../../../src/modules/attempts/application/queries/get-learner-key/get-learner-key.handler.js';
import { GetLearnerKeyQuery } from '../../../../src/modules/attempts/application/queries/get-learner-key/get-learner-key.query.js';
import { ContentClientError } from '../../../../src/shared/application/ports/content-client.port.js';
import { Result } from '../../../../src/shared/kernel/result.js';
import type { Attempt } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';

// Plan 91, step 1a.3a — the read of one attempt carries the key once it opens.

const attempt = (templateCode: string, status: string) =>
  ({ id: 'att-1', exerciseId: 'ex-1', targetLanguage: 'nb', templateCode, status }) as unknown as Attempt;

const WRITING = {
  content: { mode: 'letter', prompt: 'Skriv', points: [], rubric: [], settings: { showModel: 'afterGraded', showRubric: 'never' } },
  expectedAnswers: { points: {}, rubric: {}, model: 'Hei Kari!' },
};

const setup = (read: () => Promise<unknown>) => {
  const content = { getExerciseForAttempt: jest.fn(read) };
  return { content, handler: new GetLearnerKeyHandler(content as never) };
};

describe('GetLearnerKeyHandler', () => {
  it('reads the exercise in PRACTICE mode and returns the opened key', async () => {
    const s = setup(async () => Result.ok({ exercise: WRITING }));
    const key = await s.handler.execute(new GetLearnerKeyQuery(attempt('writing_task', 'NO_REVIEWER')));
    expect(key).toMatchObject({ templateCode: 'writing_task', model: 'Hei Kari!', rubric: null });
    expect(s.content.getExerciseForAttempt).toHaveBeenCalledWith('ex-1', 'nb', 'PRACTICE');
  });

  it('asks content-service nothing for open work or a template without a key', async () => {
    const s = setup(async () => Result.ok({ exercise: WRITING }));
    expect(await s.handler.execute(new GetLearnerKeyQuery(attempt('writing_task', 'IN_PROGRESS')))).toBeNull();
    expect(await s.handler.execute(new GetLearnerKeyQuery(attempt('multiple_choice', 'SCORED')))).toBeNull();
    expect(s.content.getExerciseForAttempt).not.toHaveBeenCalled();
  });

  it('leaves the key out when the exercise cannot be read', async () => {
    const s = setup(async () => Result.fail(new ContentClientError(503, 'down')));
    expect(await s.handler.execute(new GetLearnerKeyQuery(attempt('writing_task', 'SCORED')))).toBeNull();
  });
});
