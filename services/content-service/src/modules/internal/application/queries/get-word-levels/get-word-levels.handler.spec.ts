jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { GetWordLevelsHandler } from './get-word-levels.handler.js';
import { GetWordLevelsQuery } from './get-word-levels.query.js';

function makeHandler(rows: unknown[] = []) {
  const findMany = jest.fn().mockResolvedValue(rows);
  return { handler: new GetWordLevelsHandler({ vocabularyItem: { findMany } } as never), findMany };
}

describe('GetWordLevelsHandler (plan 105, step 1)', () => {
  it('answers the language and level of the word’s list', async () => {
    const { handler } = makeHandler([
      { id: 'w1', vocabularyList: { targetLanguage: 'nb', difficultyLevel: 'B1' } },
    ]);

    expect(await handler.execute(new GetWordLevelsQuery(['w1', 'gone']))).toEqual([
      { itemId: 'w1', language: 'nb', level: 'B1' },
    ]);
  });

  it('leaves out words of personal lists, and does not filter deleted ones', async () => {
    const { handler, findMany } = makeHandler();

    await handler.execute(new GetWordLevelsQuery(['w1']));

    expect(findMany.mock.calls[0][0].where).toEqual({
      id: { in: ['w1'] },
      vocabularyList: { personalOwner: { is: null } },
    });
  });

  it('does not query for an empty list', async () => {
    const { handler, findMany } = makeHandler();

    expect(await handler.execute(new GetWordLevelsQuery([]))).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
