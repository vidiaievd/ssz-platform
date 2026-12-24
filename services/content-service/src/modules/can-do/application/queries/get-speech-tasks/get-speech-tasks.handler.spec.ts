import { GetSpeechTasksHandler } from './get-speech-tasks.handler.js';
import { GetSpeechTasksQuery } from './get-speech-tasks.query.js';

jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

// Plan 103, step 4: the speech task map as a client reads it.

const row = (key: string, languages: string[]) => ({
  key,
  line: key.split('.')[0],
  cefrLevel: 'B1',
  spokenOnly: false,
  source: 'L 18',
  localizations: languages.map((language) => ({ language, text: `${key} ${language}` })),
  phrases: [{ phrase: 'Har du noen tips?' }],
});

function makeHandler(rows: unknown[], cached: unknown = null) {
  const findMany = jest.fn().mockResolvedValue(rows);
  const cache = { get: jest.fn().mockResolvedValue(cached), set: jest.fn() };
  const handler = new GetSpeechTasksHandler(
    { canDoDescriptor: { findMany } } as any,
    cache as any,
  );
  return { handler, findMany, cache };
}

describe('GetSpeechTasksHandler', () => {
  it('names the tasks in the asked locale, else English, and caches the answer', async () => {
    const { handler, cache } = makeHandler([
      row('be.raad', ['en', 'uk']),
      row('ordet.ta', ['en']),
    ]);

    const map = await handler.execute(new GetSpeechTasksQuery('NB', 'uk-UA'));

    expect(map.tasks.map((t) => t.title)).toEqual(['be.raad uk', 'ordet.ta en']);
    expect(map.tasks[0]).toMatchObject({ level: 'B1', phrases: ['Har du noen tips?'] });
    expect(cache.set).toHaveBeenCalledWith('content:speech-tasks:nb:uk', map, 600);
  });

  it('answers from the cache without a read', async () => {
    const cached = { language: 'nb', locale: 'en', tasks: [] };
    const { handler, findMany } = makeHandler([], cached);

    expect(await handler.execute(new GetSpeechTasksQuery('nb', 'en'))).toBe(cached);
    expect(findMany).not.toHaveBeenCalled();
  });
});
