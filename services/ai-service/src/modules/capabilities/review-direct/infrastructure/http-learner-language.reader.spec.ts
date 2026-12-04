import { HttpLearnerLanguageReader } from './http-learner-language.reader.js';

describe('HttpLearnerLanguageReader (plan 97, step 9)', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  const answer = (status: number, body: unknown = {}) => {
    const fetchMock = jest.fn(async () => new Response(JSON.stringify(body), { status }));
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  };
  const reader = new HttpLearnerLanguageReader('http://user-profile:3001', 'secret');

  it('takes the learner’s explanation language over the interface one', async () => {
    const fetchMock = answer(200, { uiLocale: 'ru', explanationLanguage: 'uk' });
    await expect(reader.explanationLanguage('u-1')).resolves.toBe('uk');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe('http://user-profile:3001/api/v1/internal/profiles/u-1');
    expect((init.headers as Record<string, string>)['x-service-token']).toBe('secret');
  });

  it('falls to the interface language when none is chosen or the profile service is older', async () => {
    answer(200, { uiLocale: 'ru', explanationLanguage: null });
    await expect(reader.explanationLanguage('u-1')).resolves.toBe('ru');
    answer(200, { uiLocale: 'nb' });
    await expect(reader.explanationLanguage('u-1')).resolves.toBe('nb');
  });

  it('null without a profile, throws on any other failure', async () => {
    answer(404);
    await expect(reader.explanationLanguage('u-1')).resolves.toBeNull();
    answer(503);
    await expect(reader.explanationLanguage('u-1')).rejects.toThrow('503');
  });
});
