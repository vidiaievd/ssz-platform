import { jest } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { ReviewContextResolver } from '../../../src/modules/attempts/application/services/review-context-resolver.js';
import { StartAttemptHandler } from '../../../src/modules/attempts/application/commands/start-attempt/start-attempt.handler.js';
import { StartAttemptCommand } from '../../../src/modules/attempts/application/commands/start-attempt/start-attempt.command.js';
import { ContentClientError } from '../../../src/shared/application/ports/content-client.port.js';
import { SystemClock } from '../../../src/shared/application/ports/clock.port.js';
import { Result } from '../../../src/shared/kernel/result.js';

// Plan 91, 1.8-205: knowing the id of a school's closed exercise was enough to work on it and to
// land in the school's review queue, while `GET exercises/:id` answered the same learner 403.

const OPEN_ATTEMPT = {
  id: 'attempt-open',
  templateCode: 'writing_task',
  validationDetails: null,
  answeredQuestions: [],
  checkedRows: [],
  pickedOptions: [],
  probeDraw: null,
  targetLanguage: 'no',
  difficultyLevel: 'B1',
  checkMode: 'PRACTICE',
  previousAttemptId: null,
  totalItems: null,
  followReturned: () => false,
};

const ENVELOPE = {
  exercise: {
    templateCode: 'writing_task',
    targetLanguage: 'no',
    difficultyLevel: 'B1',
    content: { prompt: 'Skriv om byen din.' },
    expectedAnswers: {},
    answerCheckSettings: null,
  },
  template: { answerSchema: {}, defaultCheckSettings: {} },
  targets: [],
};

function makeHandler(
  access: Result<boolean, ContentClientError>,
  options: { open?: typeof OPEN_ATTEMPT; schoolClosed?: boolean } = {},
) {
  const attempts = {
    findInProgress: jest.fn(async () => options.open ?? null),
    findOpenBoard: jest.fn(async () => null),
    findLatestReturned: jest.fn(async () => null),
    save: jest.fn(async () => undefined),
  };
  const content = {
    canViewExercise: jest.fn(async () => access),
    getExerciseForAttempt: jest.fn(async () => Result.ok(ENVELOPE)),
    getPracticedAtoms: jest.fn(async () => Result.ok([])),
    getExercisePlacement: jest.fn(async () => Result.fail(new ContentClientError(404, 'Not placed'))),
  };
  const organization = {
    resolveLearnerReviewContext: jest.fn(async () =>
      Result.ok({ schoolId: null, groupId: null, groupName: null }),
    ),
  };
  const publisher = { publish: jest.fn(async () => undefined) };
  const gate = {
    inactiveStatusOf: jest.fn(async () => null),
    assertExerciseOpen: jest.fn(async () => {
      if (options.schoolClosed) throw new ConflictException({ code: 'SCHOOL_NOT_ACTIVE', schoolStatus: 'closed' });
    }),
  };
  const handler = new StartAttemptHandler(
    attempts as never,
    content as never,
    new ReviewContextResolver(content as never, organization as never),
    publisher as never,
    new SystemClock(),
    gate as never,
  );
  return { handler, attempts, content, publisher };
}

const command = new StartAttemptCommand('user-1', 'ex-1', 'no', null, null, 'PRACTICE');

describe('StartAttemptHandler — the right to the exercise', () => {
  it('starts for a learner who may read it', async () => {
    const { handler, attempts, content } = makeHandler(Result.ok(true));

    const result = await handler.execute(command);

    expect(result.isOk).toBe(true);
    expect(content.canViewExercise).toHaveBeenCalledWith('ex-1', 'user-1');
    expect(attempts.save).toHaveBeenCalledTimes(1);
  });

  it('refuses a learner who may not: nothing read, saved or announced', async () => {
    const { handler, attempts, content, publisher } = makeHandler(Result.ok(false));

    const result = await handler.execute(command);

    expect(result.isFail && result.error).toEqual({ code: 'EXERCISE_NOT_ACCESSIBLE' });
    expect(content.getExerciseForAttempt).not.toHaveBeenCalled();
    expect(attempts.save).not.toHaveBeenCalled();
    expect(publisher.publish).not.toHaveBeenCalled();
  });

  it('refuses work replayed from a phone as well — the claim of being offline opens nothing', async () => {
    const { handler, attempts } = makeHandler(Result.ok(false));
    const at = new Date(Date.now() - 3_600_000);
    const replay = new StartAttemptCommand(
      'user-1', 'ex-1', 'no', null, null, 'PRACTICE', null, null, null,
      { at, sentAt: new Date() },
    );

    const result = await handler.execute(replay);

    expect(result.isFail && result.error).toEqual({ code: 'EXERCISE_NOT_ACCESSIBLE' });
    expect(attempts.save).not.toHaveBeenCalled();
  });

  it('passes on «no such exercise» as 404', async () => {
    const { handler } = makeHandler(Result.fail(new ContentClientError(404, 'No exercise')));

    const result = await handler.execute(command);

    expect(result.isFail && result.error).toMatchObject({ statusCode: 404 });
  });

  it.each([500, 503, 401])('does not start when the right is not known (%i)', async (status) => {
    const { handler, attempts } = makeHandler(Result.fail(new ContentClientError(status, 'away')));

    const result = await handler.execute(command);

    expect(result.isFail && result.error).toEqual({ code: 'ACCESS_UNKNOWN' });
    expect(attempts.save).not.toHaveBeenCalled();
  });

  it('answers a closed school first: the phone keeps offline work on 409 and drops it on 403', async () => {
    const { handler, content } = makeHandler(Result.ok(false), { schoolClosed: true });

    await expect(handler.execute(command)).rejects.toBeInstanceOf(ConflictException);
    expect(content.canViewExercise).not.toHaveBeenCalled();
  });

  it('hands back an attempt already open without asking again', async () => {
    const { handler, content } = makeHandler(Result.ok(false), { open: OPEN_ATTEMPT });
    const join = new StartAttemptCommand('user-1', 'ex-1', 'no', null, null, 'PRACTICE', 'attempt-open');

    const result = await handler.execute(join);

    expect(result.isOk && result.value).toMatchObject({ attemptId: 'attempt-open' });
    expect(content.canViewExercise).not.toHaveBeenCalled();
  });
});
