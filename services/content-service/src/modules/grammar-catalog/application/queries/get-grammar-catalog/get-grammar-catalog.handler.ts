import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import {
  CACHE_SERVICE,
  type ICacheService,
} from '../../../../../shared/application/ports/cache.port.js';
import { GetGrammarCatalogQuery } from './get-grammar-catalog.query.js';

export interface GrammarCatalogAtomEntry {
  /** `nb:passive.s-form`. */
  atomId: string;
  /** Usually introduced at — advice to the author, never a gate (plan 101, Р13). */
  level: string;
  title: string;
  summary: string;
}

export interface GrammarCatalogTopicEntry {
  /** `nb:passive`. */
  topicId: string;
  /** Member name of `GrammarTopic`, as a grammar rule's topic. */
  category: string;
  title: string;
  atoms: GrammarCatalogAtomEntry[];
}

export interface GrammarCatalog {
  language: string;
  locale: string;
  topics: GrammarCatalogTopicEntry[];
}

const FALLBACK_LOCALE = 'en';

/** The rows change only by a seed run. */
const CATALOG_TTL_SECONDS = 10 * 60;

const cacheKey = (language: string, locale: string) =>
  `content:grammar-catalog:${language}:${locale}`;

/** The primary subtag of a locale (`nb-NO` → `nb`); anything else is English. */
export function normaliseCatalogLocale(locale: string): string {
  const match = /^([a-z]{2,3})(?:[-_][a-z0-9]+)*$/i.exec(locale.trim());
  return match ? match[1].toLowerCase() : FALLBACK_LOCALE;
}

/** The asked locale's text, else English. */
function pickText<T extends { locale: string }>(texts: readonly T[], locale: string): T | null {
  return (
    texts.find((t) => t.locale === locale) ??
    texts.find((t) => t.locale === FALLBACK_LOCALE) ??
    null
  );
}

/**
 * The grammar catalogue of a language, topic by topic (plan 101, step 9). A replaced atom is not
 * listed — nothing new may be linked to it — and a topic left with none is dropped. A language
 * without a catalogue is an empty list, not a 404: its authors write their own atoms.
 */
@QueryHandler(GetGrammarCatalogQuery)
export class GetGrammarCatalogHandler implements IQueryHandler<
  GetGrammarCatalogQuery,
  GrammarCatalog
> {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_SERVICE) private readonly cache: ICacheService,
  ) {}

  async execute(query: GetGrammarCatalogQuery): Promise<GrammarCatalog> {
    const language = query.language.toLowerCase();
    const locale = normaliseCatalogLocale(query.locale);
    const key = cacheKey(language, locale);
    const cached = await this.cache.get<GrammarCatalog>(key);
    if (cached !== null) return cached;

    const locales = [...new Set([locale, FALLBACK_LOCALE])];
    const rows = await this.prisma.grammarCatalogTopic.findMany({
      where: { language },
      orderBy: { position: 'asc' },
      include: {
        texts: { where: { locale: { in: locales } } },
        atoms: {
          where: { replacedById: null },
          orderBy: { position: 'asc' },
          include: { texts: { where: { locale: { in: locales } } } },
        },
      },
    });

    const topics = rows.flatMap((row): GrammarCatalogTopicEntry[] => {
      const topicText = pickText(row.texts, locale);
      const atoms = row.atoms.flatMap((atom): GrammarCatalogAtomEntry[] => {
        const text = pickText(atom.texts, locale);
        if (!text) return [];
        return [{ atomId: atom.id, level: atom.level, title: text.title, summary: text.summary }];
      });
      if (!topicText || atoms.length === 0) return [];
      return [{ topicId: row.id, category: row.category, title: topicText.title, atoms }];
    });

    const catalog: GrammarCatalog = { language, locale, topics };
    await this.cache.set(key, catalog, CATALOG_TTL_SECONDS);
    return catalog;
  }
}
