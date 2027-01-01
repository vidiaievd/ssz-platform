jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { GetReadableWordHandler } from './get-readable-word.handler.js';
import { GetReadableWordQuery } from './get-readable-word.query.js';

const LEARNER = 'b0000000-0000-4000-8000-000000000002';
const ITEM = 'a0000000-0000-5000-8000-000000000001';
const LIST = 'c0000000-0000-5000-8000-000000000003';

interface Given {
  item?: { word: string } | null;
  kept?: boolean;
  allowed?: boolean;
  list?: object | null;
}

function setup({ item = { word: 'passe på ...' }, kept = false, allowed = true, list }: Given = {}) {
  const prisma = {
    vocabularyItem: {
      findFirst: jest.fn().mockResolvedValue(
        item && {
          id: ITEM,
          word: item.word,
          vocabularyListId: LIST,
          vocabularyList: { targetLanguage: 'nb' },
        },
      ),
    },
    personalVocabularyEntry: { findUnique: jest.fn().mockResolvedValue(kept ? { id: 'e1' } : null) },
  };
  const visibility = { canAccess: jest.fn().mockResolvedValue({ allowed }) };
  const entities = { resolve: jest.fn().mockResolvedValue(list === undefined ? { id: LIST } : list) };
  const handler = new GetReadableWordHandler(prisma as never, visibility as never, entities as never);
  return {
    ask: () => handler.execute(new GetReadableWordQuery(ITEM, LEARNER)),
    prisma,
    visibility,
  };
}

describe('GetReadableWordHandler (plan 106, К3)', () => {
  it('gives the word as written with its language to whoever may view its list', async () => {
    const { ask, visibility } = setup();
    expect(await ask()).toEqual({ itemId: ITEM, word: 'passe på ...', language: 'nb' });
    // On the learner's behalf: no admin powers ride along with the service token.
    expect(visibility.canAccess).toHaveBeenCalledWith(
      { userId: LEARNER, roles: [], isPlatformAdmin: false },
      { id: LIST },
      'view',
    );
  });

  it("answers nothing for a word of a list closed to the learner — somebody else's personal list", async () => {
    expect(await setup({ allowed: false }).ask()).toBeNull();
  });

  it('keeps a word of «My words» readable when its list is closed to the learner', async () => {
    const { ask, visibility } = setup({ kept: true, allowed: false });
    expect(await ask()).toMatchObject({ itemId: ITEM });
    expect(visibility.canAccess).not.toHaveBeenCalled();
  });

  it('answers nothing for an unknown or deleted word, or one whose list is gone', async () => {
    const { ask, prisma } = setup({ item: null });
    expect(await ask()).toBeNull();
    expect(prisma.vocabularyItem.findFirst.mock.calls[0][0].where).toEqual({
      id: ITEM,
      deletedAt: null,
      vocabularyList: { deletedAt: null },
    });
    expect(await setup({ list: null }).ask()).toBeNull();
  });
});
