jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { UserDataExportPrismaReader } from './user-data-export.prisma.reader.js';

const at = new Date('2026-11-01T10:00:00Z');

function setup(rows: Partial<Record<string, unknown[]>> = {}) {
  const table = (name: string) => ({ findMany: jest.fn().mockResolvedValue(rows[name] ?? []) });
  const prisma = {
    personalVocabularyEntry: table('personalVocabularyEntry'),
    personalVocabularyList: table('personalVocabularyList'),
    contentEntitlement: table('contentEntitlement'),
    contentShare: table('contentShare'),
    container: table('container'),
    lesson: table('lesson'),
    vocabularyList: table('vocabularyList'),
    exercise: table('exercise'),
    grammarRule: table('grammarRule'),
  };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('reads what the eraser deletes and what the user authored, by the user', async () => {
    const { prisma, reader } = setup();

    const content = await reader.read('u1');

    expect(content).toEqual({
      sections: {
        words: [],
        personalLists: [],
        entitlements: [],
        sharesReceived: [],
        authored: [],
      },
      assets: [],
    });
    expect(prisma.personalVocabularyEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
    expect(prisma.contentShare.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sharedWithUserId: 'u1' } }),
    );
    expect(prisma.exercise.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerUserId: 'u1', deletedAt: null } }),
    );
    // The personal lists are exported item by item, not again in the authored index.
    expect(prisma.vocabularyList.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerUserId: 'u1', deletedAt: null, personalOwner: { is: null } },
      }),
    );
  });

  it('exports the words with what the learner wrote, and no one else’s id', async () => {
    const { reader } = setup({
      personalVocabularyEntry: [
        {
          id: 'entry-1',
          userId: 'u1',
          targetLanguage: 'nb',
          vocabularyItemId: 'item-1',
          surfaceForm: 'huset',
          contextSentence: 'Huset er rødt.',
          createdAt: at,
          updatedAt: at,
          vocabularyItem: { word: 'hus' },
        },
      ],
      personalVocabularyList: [
        {
          userId: 'u1',
          targetLanguage: 'nb',
          createdAt: at,
          vocabularyList: {
            id: 'list-1',
            title: 'Mine ord',
            items: [
              {
                id: 'item-2',
                word: 'katt',
                translations: [
                  {
                    id: 'tr-1',
                    translationLanguage: 'uk',
                    primaryTranslation: 'кіт',
                    alternativeTranslations: [],
                    createdByUserId: 'u1',
                  },
                ],
                usageExamples: [
                  {
                    id: 'ex-1',
                    exampleText: 'En katt.',
                    translations: [{ translationLanguage: 'uk', translatedText: 'Кіт.' }],
                  },
                ],
                createdAt: at,
                updatedAt: at,
              },
            ],
          },
        },
      ],
      contentShare: [
        {
          id: 'share-1',
          entityType: 'CONTAINER',
          entityId: 'c9',
          sharedByUserId: 'teacher-1',
          permission: 'READ',
          createdAt: at,
        },
      ],
      contentEntitlement: [
        {
          id: 'ent-1',
          containerId: 'c1',
          entitlementType: 'PURCHASE',
          grantedByUserId: 'admin-1',
          metadata: { order: 'x' },
          grantedAt: at,
        },
      ],
      exercise: [
        {
          id: 'my-ex',
          title: null,
          targetLanguage: 'nb',
          visibility: 'private',
          createdAt: at,
          updatedAt: at,
        },
      ],
      container: [
        {
          id: 'my-course',
          title: 'Kurs',
          containerType: 'COURSE',
          targetLanguage: 'nb',
          visibility: 'public',
          createdAt: at,
          updatedAt: at,
        },
      ],
    });

    const { sections } = await reader.read('u1');

    expect(sections.words).toEqual([
      expect.objectContaining({
        word: 'hus',
        surfaceForm: 'huset',
        contextSentence: 'Huset er rødt.',
      }),
    ]);
    expect(sections.personalLists).toEqual([
      expect.objectContaining({
        title: 'Mine ord',
        items: [
          expect.objectContaining({
            word: 'katt',
            translations: [expect.objectContaining({ primaryTranslation: 'кіт' })],
            examples: [
              {
                exampleText: 'En katt.',
                contextNote: undefined,
                translations: [{ translationLanguage: 'uk', translatedText: 'Кіт.' }],
              },
            ],
          }),
        ],
      }),
    ]);
    expect(sections.authored).toEqual([
      expect.objectContaining({
        entityType: 'container',
        id: 'my-course',
        containerType: 'COURSE',
      }),
      expect.objectContaining({ entityType: 'exercise', id: 'my-ex', title: null }),
    ]);
    const text = JSON.stringify(sections);
    for (const hidden of ['teacher-1', 'admin-1', '"order"', 'entry-1', 'share-1', 'ent-1', 'tr-1'])
      expect(text).not.toContain(hidden);
  });
});
