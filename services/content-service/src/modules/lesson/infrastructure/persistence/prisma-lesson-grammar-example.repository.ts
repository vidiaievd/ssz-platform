import { Injectable } from '@nestjs/common';
import { isCatalogAtomKey } from '@ssz/contracts';
import { isUUID } from 'class-validator';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import {
  catalogLocales,
  normaliseCatalogLocale,
  pickCatalogText,
} from '../../../../shared/grammar-atoms/catalog-text.js';
import { loadAtomAddresses } from '../../../../shared/grammar-atoms/load-atom-addresses.js';
import type {
  ExampleAtom,
  GrammarExamplePlace,
  GrammarExampleView,
  ILessonGrammarExampleRepository,
} from '../../domain/repositories/lesson-grammar-example.repository.interface.js';
import { MarkdownParagraphSplitterService } from '../../domain/services/markdown-paragraph-splitter.service.js';
import { LessonTextSpanMapper } from './mappers/lesson-text-span.mapper.js';

interface CourseAtom {
  id: string;
  title: string;
  grammarRule: { id: string; title: string; targetLanguage: string };
}

@Injectable()
export class PrismaLessonGrammarExampleRepository implements ILessonGrammarExampleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async resolveAtoms(writtenIds: readonly string[]): Promise<Map<string, ExampleAtom>> {
    const out = new Map<string, ExampleAtom>();
    if (writtenIds.length === 0) return out;

    const [addresses, living] = await Promise.all([
      loadAtomAddresses(this.prisma, writtenIds),
      this.livingCourseAtoms(writtenIds),
    ]);
    const keys = writtenIds.flatMap((id) => addresses.catalogKeyOf(id) ?? []);
    const catalog = await this.prisma.grammarCatalogAtom.findMany({
      where: { id: { in: keys } },
      select: { id: true, topic: { select: { language: true } } },
    });
    const languageOfKey = new Map(catalog.map((atom) => [atom.id, atom.topic.language]));

    for (const id of writtenIds) {
      const key = addresses.catalogKeyOf(id);
      const own = living.get(id);
      if (own) {
        out.set(id, {
          atomId: id,
          catalogAtomId: key,
          language: own.grammarRule.targetLanguage,
        });
        continue;
      }
      const language = key === null ? undefined : languageOfKey.get(key);
      if (key !== null && language !== undefined) {
        out.set(id, { atomId: key, catalogAtomId: key, language });
      }
    }
    return out;
  }

  async replace(lessonId: string, atomIds: readonly string[], userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Two saves at once would each see the other's rows only after its own delete.
      await tx.$queryRaw`SELECT 1 FROM lessons WHERE id = ${lessonId}::uuid FOR UPDATE`;
      await tx.lessonGrammarExample.deleteMany({ where: { lessonId } });
      if (atomIds.length === 0) return;
      await tx.lessonGrammarExample.createMany({
        data: atomIds.map((atomId, position) => ({
          lessonId,
          atomId,
          position,
          createdByUserId: userId,
        })),
      });
    });
  }

  async describe(lessonId: string, locale: string): Promise<GrammarExampleView[]> {
    const rows = await this.prisma.lessonGrammarExample.findMany({
      where: { lessonId },
      orderBy: { position: 'asc' },
      select: { atomId: true, lesson: { select: { ownerUserId: true, ownerSchoolId: true } } },
    });
    if (rows.length === 0) return [];

    const writtenIds = rows.map((row) => row.atomId);
    const resolved = await this.resolveAtoms(writtenIds);
    const keys = [...new Set([...resolved.values()].flatMap((atom) => atom.catalogAtomId ?? []))];
    const textLocale = normaliseCatalogLocale(locale);
    const { ownerUserId, ownerSchoolId } = rows[0].lesson;

    const [own, catalog, linked, spans] = await Promise.all([
      this.livingCourseAtoms(writtenIds),
      this.prisma.grammarCatalogAtom.findMany({
        where: { id: { in: keys } },
        select: {
          id: true,
          level: true,
          texts: {
            where: { locale: { in: catalogLocales(textLocale) } },
            select: { locale: true, title: true },
          },
        },
      }),
      // The rules that teach the same fact: the reader links the one its course holds. Only the
      // lesson owner's rules and public ones — a stranger's private rule is not to be named.
      this.prisma.grammarRuleAtom.findMany({
        where: {
          deletedAt: null,
          catalogAtom: { OR: [{ id: { in: keys } }, { replacedById: { in: keys } }] },
          grammarRule: {
            deletedAt: null,
            OR: [
              { visibility: 'PUBLIC' },
              ownerSchoolId === null ? { ownerUserId, ownerSchoolId: null } : { ownerSchoolId },
            ],
          },
        },
        select: {
          catalogAtom: { select: { id: true, replacedById: true } },
          grammarRule: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.grammarPlaces(lessonId),
    ]);
    const catalogById = new Map(catalog.map((atom) => [atom.id, atom]));

    return writtenIds.map((writtenId) => {
      const atom = resolved.get(writtenId);
      if (!atom) {
        return {
          atomId: writtenId,
          catalogAtomId: null,
          title: null,
          level: null,
          broken: true,
          rules: [],
          places: [],
        };
      }
      const courseAtom = own.get(atom.atomId);
      const fact = atom.catalogAtomId === null ? undefined : catalogById.get(atom.catalogAtomId);

      const rules = new Map<string, string>();
      if (courseAtom) rules.set(courseAtom.grammarRule.id, courseAtom.grammarRule.title);
      for (const row of linked) {
        const key = row.catalogAtom?.replacedById ?? row.catalogAtom?.id;
        if (key === atom.catalogAtomId) rules.set(row.grammarRule.id, row.grammarRule.title);
      }

      return {
        atomId: atom.atomId,
        catalogAtomId: atom.catalogAtomId,
        title:
          courseAtom?.title ??
          pickCatalogText(fact?.texts ?? [], textLocale)?.title ??
          atom.catalogAtomId,
        level: fact?.level ?? null,
        broken: false,
        rules: [...rules].map(([ruleId, title]) => ({ ruleId, title })),
        places: spans.filter((span) => rules.has(span.ruleId)).map((span) => span.place),
      };
    });
  }

  private async livingCourseAtoms(ids: readonly string[]): Promise<Map<string, CourseAtom>> {
    const uuids = ids.filter((id) => !isCatalogAtomKey(id) && isUUID(id));
    if (uuids.length === 0) return new Map();
    const atoms = await this.prisma.grammarRuleAtom.findMany({
      where: { id: { in: uuids }, deletedAt: null, grammarRule: { deletedAt: null } },
      select: {
        id: true,
        title: true,
        grammarRule: { select: { id: true, title: true, targetLanguage: true } },
      },
    });
    return new Map(atoms.map((atom) => [atom.id, atom]));
  }

  /** The lesson's grammar marks that still stand on the text they were put on. */
  private async grammarPlaces(
    lessonId: string,
  ): Promise<Array<{ ruleId: string; place: GrammarExamplePlace }>> {
    const variants = await this.prisma.lessonContentVariant.findMany({
      where: { lessonId, deletedAt: null, textSpans: { some: { kind: 'GRAMMAR' } } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        bodyMarkdown: true,
        textSpans: {
          where: { kind: 'GRAMMAR' },
          orderBy: [{ paragraphIndex: 'asc' }, { charStart: 'asc' }],
        },
      },
    });

    return variants.flatMap((variant) => {
      const paragraphs = MarkdownParagraphSplitterService.split(variant.bodyMarkdown);
      return variant.textSpans.flatMap((row) => {
        const span = LessonTextSpanMapper.toDomain(row);
        if (span.refId === null || span.brokenReasonAgainst(paragraphs) !== null) return [];
        return [
          {
            ruleId: span.refId,
            place: {
              variantId: variant.id,
              spanId: span.id,
              paragraphIndex: span.paragraphIndex,
              charStart: span.charStart,
              charEnd: span.charEnd,
              text: span.textSnapshot,
            },
          },
        ];
      });
    });
  }
}
