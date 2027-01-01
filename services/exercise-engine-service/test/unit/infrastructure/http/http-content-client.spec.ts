import { jest } from '@jest/globals';
import { of, throwError } from 'rxjs';
import { AxiosError } from 'axios';
import { HttpContentClient } from '../../../../src/infrastructure/http/http-content-client.js';
import { ContentClientError } from '../../../../src/shared/application/ports/content-client.port.js';

const makeAxiosError = (status: number, message: string): AxiosError => {
  const err = new AxiosError(message);
  err.response = {
    status,
    data: { message },
    statusText: String(status),
    headers: {},
    config: {} as any,
  };
  return err;
};

const mockHttpService = { get: jest.fn() };

const mockConfig = {
  get: jest.fn().mockImplementation((key: string) => {
    const map: Record<string, unknown> = {
      content: { baseUrl: 'http://content:3003', timeoutMs: 2000, retries: 2 },
      internalServiceToken: 'test-token',
    };
    return map[key];
  }),
};

const makeClient = () =>
  new HttpContentClient(mockHttpService as any, mockConfig as any);

const stubDefinition = {
  exercise: {
    id: 'ex-1',
    templateCode: 'multiple_choice',
    targetLanguage: 'no',
    difficultyLevel: 'B1',
    content: {},
    expectedAnswers: {},
    answerCheckSettings: null,
  },
  template: {
    code: 'multiple_choice',
    contentSchema: {},
    answerSchema: {},
    defaultCheckSettings: {},
    supportedLanguages: null,
  },
  instruction: null,
};

describe('HttpContentClient', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns Result.ok with exercise definition on success', async () => {
    mockHttpService.get.mockReturnValue(of({ data: stubDefinition }));
    const client = makeClient();

    const result = await client.getExerciseForAttempt('ex-1', 'no', 'PRACTICE');

    expect(result.isOk).toBe(true);
    expect(result.value).toEqual(stubDefinition);
    expect(mockHttpService.get).toHaveBeenCalledWith(
      'http://content:3003/api/v1/internal/exercises/ex-1',
      expect.objectContaining({
        params: { language: 'no', mode: 'practice' },
        headers: { 'x-internal-token': 'test-token' },
      }),
    );
  });

  it('asks whether this person may view the exercise', async () => {
    mockHttpService.get.mockReturnValue(of({ data: { isVisible: false, reason: 'private', title: null } }));

    const result = await makeClient().canViewExercise('ex-1', 'user-1');

    expect(result.isOk && result.value).toBe(false);
    expect(mockHttpService.get).toHaveBeenCalledWith(
      'http://content:3003/api/v1/internal/content-items/EXERCISE/ex-1/visibility',
      expect.objectContaining({
        params: { userId: 'user-1' },
        headers: { 'x-internal-token': 'test-token' },
      }),
    );
  });

  it('does not read a failed answer about the right as a yes', async () => {
    mockHttpService.get.mockReturnValue(throwError(() => makeAxiosError(500, 'organization is away')));

    const result = await makeClient().canViewExercise('ex-1', 'user-1');

    expect(result.isFail && result.error).toMatchObject({ statusCode: 500 });
  });

  it('returns Result.fail with status 404 when exercise not found', async () => {
    mockHttpService.get.mockReturnValue(throwError(() => makeAxiosError(404, 'Not found')));
    const client = makeClient();

    const result = await client.getExerciseForAttempt('missing', 'no', 'PRACTICE');

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(ContentClientError);
    expect((result.error as ContentClientError).statusCode).toBe(404);
  });

  it('returns Result.fail with status 500 on server error', async () => {
    mockHttpService.get.mockReturnValue(throwError(() => makeAxiosError(500, 'Internal error')));
    const client = makeClient();

    const result = await client.getExerciseForAttempt('ex-1', 'no', 'PRACTICE');

    expect(result.isFail).toBe(true);
    expect((result.error as ContentClientError).statusCode).toBe(500);
  });

  it('returns Result.fail with status 500 on network error (no response)', async () => {
    const networkErr = new AxiosError('Network Error');
    mockHttpService.get.mockReturnValue(throwError(() => networkErr));
    const client = makeClient();

    const result = await client.getExerciseForAttempt('ex-1', 'no', 'PRACTICE');

    expect(result.isFail).toBe(true);
    expect((result.error as ContentClientError).statusCode).toBe(500);
  });

  it('takes words and rules for practised atoms, never the text of the exercise (plan 101, step 36)', async () => {
    mockHttpService.get.mockReturnValue(
      of({
        data: [
          { sourceType: 'vocabulary_item', sourceId: 'word-1' },
          { sourceType: 'lesson', sourceId: 'lesson-1' },
          { sourceType: 'grammar_rule', sourceId: 'rule-1' },
        ],
      }),
    );

    const result = await makeClient().getPracticedAtoms('ex-1');

    expect(result.value).toEqual([
      { atomType: 'vocabulary_item', atomId: 'word-1' },
      { atomType: 'grammar_rule', atomId: 'rule-1' },
    ]);
  });

  it('returns Result.fail with status 500 on unexpected non-axios error', async () => {
    mockHttpService.get.mockReturnValue(throwError(() => new Error('unexpected')));
    const client = makeClient();

    const result = await client.getExerciseForAttempt('ex-1', 'no', 'PRACTICE');

    expect(result.isFail).toBe(true);
    expect((result.error as ContentClientError).statusCode).toBe(500);
  });
});
