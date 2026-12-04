import { CATALOG_LANGUAGES_CACHE_KEY, GetCatalogLanguagesHandler } from './catalog-languages.handler.js';

const languages = [{ code: 'nb', courses: 3 }];

function setup(cache: { get?: jest.Mock; set?: jest.Mock } = {}) {
  const reader = { read: jest.fn().mockResolvedValue(languages) };
  const store = {
    get: cache.get ?? jest.fn().mockResolvedValue(null),
    set: cache.set ?? jest.fn().mockResolvedValue(undefined),
    delete: jest.fn(),
    deleteByPattern: jest.fn(),
  };
  return { reader, store, handler: new GetCatalogLanguagesHandler(reader, store) };
}

describe('GetCatalogLanguagesHandler (plan 97, step 7a)', () => {
  it('reads the database on a miss and keeps the answer 10 minutes', async () => {
    const { handler, reader, store } = setup();
    await expect(handler.execute()).resolves.toEqual(languages);
    expect(reader.read).toHaveBeenCalledTimes(1);
    expect(store.set).toHaveBeenCalledWith(CATALOG_LANGUAGES_CACHE_KEY, languages, 600);
  });

  it('answers from the cache without the database', async () => {
    const { handler, reader } = setup({ get: jest.fn().mockResolvedValue([{ code: 'en', courses: 1 }]) });
    await expect(handler.execute()).resolves.toEqual([{ code: 'en', courses: 1 }]);
    expect(reader.read).not.toHaveBeenCalled();
  });

  it('answers from the database when Redis fails either way', async () => {
    const { handler } = setup({
      get: jest.fn().mockRejectedValue(new Error('down')),
      set: jest.fn().mockRejectedValue(new Error('down')),
    });
    await expect(handler.execute()).resolves.toEqual(languages);
  });
});
