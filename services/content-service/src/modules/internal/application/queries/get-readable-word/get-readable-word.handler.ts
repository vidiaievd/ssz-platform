import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { VisibilityCheckerService } from '../../../../../shared/access-control/domain/services/visibility-checker.service.js';
import { TaggableEntityType } from '../../../../../shared/access-control/domain/types/taggable-entity-type.js';
import { EntityResolverRegistry } from '../../../../../shared/access-control/infrastructure/registry/entity-resolver-registry.js';
import { GetReadableWordQuery } from './get-readable-word.query.js';

export interface ReadableWord {
  itemId: string;
  /** The entry as written: «passe på ...», «en/ei bok». */
  word: string;
  /** The language of its list. */
  language: string;
}

/**
 * The word behind an id, for a learner who may read it — the exercise engine asks before it has
 * the learner's take of a card heard (plan 106, К3): the text comes from here, never from the
 * client.
 *
 * A word is readable with its list, by the same rule the list itself is opened with
 * (`VisibilityCheckerService`, no platform-admin powers); a personal list is private, so nobody
 * else's words are. A word the learner keeps among «My words» stays theirs to practise even when
 * its list is closed to them.
 *
 * Null for anything else — unknown, deleted, somebody else's: the caller must not learn which.
 */
@QueryHandler(GetReadableWordQuery)
export class GetReadableWordHandler implements IQueryHandler<GetReadableWordQuery, ReadableWord | null> {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityCheckerService,
    private readonly entities: EntityResolverRegistry,
  ) {}

  async execute({ itemId, userId }: GetReadableWordQuery): Promise<ReadableWord | null> {
    const item = await this.prisma.vocabularyItem.findFirst({
      where: { id: itemId, deletedAt: null, vocabularyList: { deletedAt: null } },
      select: {
        id: true,
        word: true,
        vocabularyListId: true,
        vocabularyList: { select: { targetLanguage: true } },
      },
    });
    if (!item) return null;
    if (!(await this.mayRead(item.id, item.vocabularyListId, userId))) return null;
    return { itemId: item.id, word: item.word, language: item.vocabularyList.targetLanguage };
  }

  private async mayRead(itemId: string, listId: string, userId: string): Promise<boolean> {
    const kept = await this.prisma.personalVocabularyEntry.findUnique({
      where: { userId_vocabularyItemId: { userId, vocabularyItemId: itemId } },
      select: { id: true },
    });
    if (kept) return true;

    const list = await this.entities.resolve(TaggableEntityType.VOCABULARY_LIST, listId);
    if (!list) return false;
    const decision = await this.visibility.canAccess(
      { userId, roles: [], isPlatformAdmin: false },
      list,
      'view',
    );
    return decision.allowed;
  }
}
