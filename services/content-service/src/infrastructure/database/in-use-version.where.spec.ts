// The mappers read enum members at import; the query under test needs none of them.
jest.mock('../../../generated/prisma/client.js', () => ({
  Prisma: {},
  $Enums: new Proxy({}, { get: () => new Proxy({}, { get: (_t, name) => name }) }),
}));
jest.mock('./prisma.service.js', () => ({ PrismaService: class {} }));

import { PrismaExerciseRepository } from '../../modules/exercise/infrastructure/persistence/prisma-exercise.repository.js';
import { PrismaGrammarRuleRepository } from '../../modules/grammar-rule/infrastructure/persistence/prisma-grammar-rule.repository.js';
import { PrismaLessonRepository } from '../../modules/lesson/infrastructure/persistence/prisma-lesson.repository.js';
import { PrismaVocabularyListRepository } from '../../modules/vocabulary/infrastructure/persistence/prisma-vocabulary-list.repository.js';

// Plan 91, 1.8-229: a deleted course must not keep its material from being deleted.
describe('hasPublishedContainerReferences', () => {
  it.each([
    ['EXERCISE', PrismaExerciseRepository],
    ['GRAMMAR_RULE', PrismaGrammarRuleRepository],
    ['LESSON', PrismaLessonRepository],
    ['VOCABULARY_LIST', PrismaVocabularyListRepository],
  ])('%s: only released versions of containers still there count', async (itemType, Repository) => {
    const findFirst = jest.fn().mockResolvedValueOnce({ id: 'item' }).mockResolvedValueOnce(null);
    const repository = new Repository({ containerItem: { findFirst } } as never, {} as never);

    expect(await repository.hasPublishedContainerReferences('m1')).toBe(true);
    expect(await repository.hasPublishedContainerReferences('m1')).toBe(false);
    expect(findFirst.mock.calls[0][0].where).toEqual({
      itemType,
      itemId: 'm1',
      containerVersion: {
        status: { in: ['PUBLISHED', 'DEPRECATED'] },
        container: { deletedAt: null },
      },
    });
  });
});
