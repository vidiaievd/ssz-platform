import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { GetWordLevelsQuery } from './get-word-levels.query.js';

export interface WordLevel {
  itemId: string;
  /** The language the word is in, `nb`. */
  language: string;
  /** The level of the word's list: a word has none of its own. */
  level: string;
}

/**
 * The level of each word, for the learner profile (plan 105, step 1). A word of a learner's own
 * list is left out: such a list is created with a level nobody chose. Soft-deleted words are
 * answered — what a learner knows does not change because an author took a list away.
 */
@QueryHandler(GetWordLevelsQuery)
export class GetWordLevelsHandler implements IQueryHandler<GetWordLevelsQuery, WordLevel[]> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetWordLevelsQuery): Promise<WordLevel[]> {
    if (query.vocabularyItemIds.length === 0) return [];
    const rows = await this.prisma.vocabularyItem.findMany({
      where: {
        id: { in: [...query.vocabularyItemIds] },
        vocabularyList: { personalOwner: { is: null } },
      },
      select: {
        id: true,
        vocabularyList: { select: { targetLanguage: true, difficultyLevel: true } },
      },
    });
    return rows.map((row) => ({
      itemId: row.id,
      language: row.vocabularyList.targetLanguage,
      level: row.vocabularyList.difficultyLevel,
    }));
  }
}
