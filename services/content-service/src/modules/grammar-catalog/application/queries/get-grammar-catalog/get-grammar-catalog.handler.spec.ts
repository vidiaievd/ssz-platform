import { normaliseCatalogLocale } from '../../../../../shared/grammar-atoms/catalog-text.js';
import { GetGrammarCatalogHandler } from './get-grammar-catalog.handler.js';
import { GetGrammarCatalogQuery } from './get-grammar-catalog.query.js';

jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

// Plan 101, step 9: the author's list of a language's grammar.

const texts = (title: string) => [
  { locale: 'en', title: `${title} en`, summary: 's' },
  { locale: 'uk', title: `${title} uk`, summary: 's' },
];
const topic = (id: string, atoms: unknown[]) => ({
  id,
  category: 'VOICE',
  texts: texts(id),
  atoms,
});

function makeHandler(rows: unknown[], cached: unknown = null) {
  const findMany = jest.fn().mockResolvedValue(rows);
  const cache = { get: jest.fn().mockResolvedValue(cached), set: jest.fn() };
  const handler = new GetGrammarCatalogHandler(
    { grammarCatalogTopic: { findMany } } as any,
    cache as any,
  );
  return { handler, findMany, cache };
}

describe('GetGrammarCatalogHandler', () => {
  it('lists topics with their atoms in the asked locale, and leaves replaced atoms out', async () => {
    const { handler, findMany, cache } = makeHandler([
      topic('nb:passive', [{ id: 'nb:passive.s-form', level: 'B1', texts: texts('s') }]),
      topic('nb:empty', []),
    ]);

    const catalog = await handler.execute(new GetGrammarCatalogQuery('NB', 'uk-UA'));

    expect(catalog).toEqual({
      language: 'nb',
      locale: 'uk',
      topics: [
        {
          topicId: 'nb:passive',
          category: 'VOICE',
          title: 'nb:passive uk',
          atoms: [{ atomId: 'nb:passive.s-form', level: 'B1', title: 's uk', summary: 's' }],
        },
      ],
    });
    expect(findMany.mock.calls[0][0].include.atoms.where).toEqual({ replacedById: null });
    expect(cache.set).toHaveBeenCalledWith('content:grammar-catalog:nb:uk', catalog, 600);
  });

  it('answers English where the locale has no text', async () => {
    const { handler } = makeHandler([
      topic('nb:passive', [{ id: 'nb:passive.s-form', level: 'B1', texts: texts('s') }]),
    ]);

    const catalog = await handler.execute(new GetGrammarCatalogQuery('nb', 'de'));

    expect(catalog.topics[0].atoms[0].title).toBe('s en');
  });

  it('serves the cached list without a query', async () => {
    const cached = { language: 'nb', locale: 'en', topics: [] };
    const { handler, findMany } = makeHandler([], cached);

    await expect(handler.execute(new GetGrammarCatalogQuery('nb', 'en'))).resolves.toBe(cached);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('keeps a malformed locale out of the cache key', () => {
    expect(normaliseCatalogLocale('../../x')).toBe('en');
    expect(normaliseCatalogLocale('nb-NO')).toBe('nb');
  });
});
