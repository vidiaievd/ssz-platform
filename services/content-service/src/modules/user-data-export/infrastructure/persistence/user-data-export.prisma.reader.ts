import { Injectable } from '@nestjs/common';
import type { UserDataExportContent } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { IUserDataExportReader } from '../../application/ports/user-data-export-reader.port.js';

/**
 * The rows `DeletedUserPrismaEraser` deletes — the learner's words («Мои слова»), their personal lists
 * with the translations and examples they wrote, content entitlements and shares received — plus an
 * index of what they authored, which the eraser leaves in place (it belongs to the courses it is in).
 * Authored material is listed by title, not copied: its body is open to its author in the editor.
 *
 * Left out: who granted or shared (another person's id), grant metadata, row ids nothing joins on.
 */
@Injectable()
export class UserDataExportPrismaReader implements IUserDataExportReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<UserDataExportContent> {
    const owned = { ownerUserId: userId, deletedAt: null };
    const [
      words,
      personalLists,
      entitlements,
      shares,
      containers,
      lessons,
      lists,
      exercises,
      rules,
    ] = await Promise.all([
      this.prisma.personalVocabularyEntry.findMany({
        where: { userId },
        include: { vocabularyItem: { select: { word: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.personalVocabularyList.findMany({
        where: { userId },
        include: {
          vocabularyList: {
            include: {
              items: {
                orderBy: { position: 'asc' },
                include: {
                  translations: true,
                  usageExamples: { orderBy: { position: 'asc' }, include: { translations: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.contentEntitlement.findMany({ where: { userId }, orderBy: { grantedAt: 'asc' } }),
      this.prisma.contentShare.findMany({
        where: { sharedWithUserId: userId },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.container.findMany({ where: owned, orderBy: { createdAt: 'asc' } }),
      this.prisma.lesson.findMany({ where: owned, orderBy: { createdAt: 'asc' } }),
      // The personal lists are already above, item by item.
      this.prisma.vocabularyList.findMany({
        where: { ...owned, personalOwner: { is: null } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.exercise.findMany({ where: owned, orderBy: { createdAt: 'asc' } }),
      this.prisma.grammarRule.findMany({ where: owned, orderBy: { createdAt: 'asc' } }),
    ]);

    return {
      sections: {
        words: words.map((w) => ({
          word: w.vocabularyItem.word,
          surfaceForm: w.surfaceForm,
          targetLanguage: w.targetLanguage,
          vocabularyItemId: w.vocabularyItemId,
          contextSentence: w.contextSentence,
          sourceVariantId: w.sourceVariantId,
          sourceParagraph: w.sourceParagraph,
          sourceCharStart: w.sourceCharStart,
          createdAt: w.createdAt,
          updatedAt: w.updatedAt,
        })),
        personalLists: personalLists.map(({ targetLanguage, createdAt, vocabularyList: l }) => ({
          targetLanguage,
          title: l.title,
          createdAt,
          items: l.items.map((i) => ({
            word: i.word,
            partOfSpeech: i.partOfSpeech,
            ipaTranscription: i.ipaTranscription,
            grammaticalProperties: i.grammaticalProperties,
            register: i.register,
            notes: i.notes,
            translations: i.translations.map((t) => ({
              translationLanguage: t.translationLanguage,
              primaryTranslation: t.primaryTranslation,
              alternativeTranslations: t.alternativeTranslations,
              definition: t.definition,
              usageNotes: t.usageNotes,
              falseFriendWarning: t.falseFriendWarning,
            })),
            examples: i.usageExamples.map((e) => ({
              exampleText: e.exampleText,
              contextNote: e.contextNote,
              translations: e.translations.map((t) => ({
                translationLanguage: t.translationLanguage,
                translatedText: t.translatedText,
              })),
            })),
            createdAt: i.createdAt,
            updatedAt: i.updatedAt,
            deletedAt: i.deletedAt,
          })),
        })),
        entitlements: entitlements.map((e) => ({
          containerId: e.containerId,
          entitlementType: e.entitlementType,
          grantedAt: e.grantedAt,
          expiresAt: e.expiresAt,
          revokedAt: e.revokedAt,
          sourceReference: e.sourceReference,
        })),
        sharesReceived: shares.map((s) => ({
          entityType: s.entityType,
          entityId: s.entityId,
          permission: s.permission,
          note: s.note,
          expiresAt: s.expiresAt,
          revokedAt: s.revokedAt,
          createdAt: s.createdAt,
        })),
        authored: [
          ...containers.map((c) => indexRow('container', c, { containerType: c.containerType })),
          ...lessons.map((l) => indexRow('lesson', l, { kind: l.kind })),
          ...lists.map((l) => indexRow('vocabulary_list', l)),
          ...exercises.map((e) => indexRow('exercise', e)),
          ...rules.map((r) => indexRow('grammar_rule', r)),
        ],
      },
      assets: [],
    };
  }
}

interface AuthoredRow {
  id: string;
  title: string | null;
  targetLanguage: string;
  visibility: string;
  createdAt: Date;
  updatedAt: Date;
}

/** One line of the authored index: what it is, its title and where it is visible. */
function indexRow(entityType: string, row: AuthoredRow, extra: Record<string, unknown> = {}) {
  return {
    entityType,
    id: row.id,
    title: row.title,
    targetLanguage: row.targetLanguage,
    visibility: row.visibility,
    ...extra,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
