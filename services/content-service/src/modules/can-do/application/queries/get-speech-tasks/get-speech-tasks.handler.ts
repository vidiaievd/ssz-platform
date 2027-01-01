import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import {
  CACHE_SERVICE,
  type ICacheService,
} from '../../../../../shared/application/ports/cache.port.js';
import {
  catalogLocales,
  normaliseCatalogLocale,
} from '../../../../../shared/grammar-atoms/catalog-text.js';
import { GetSpeechTasksQuery } from './get-speech-tasks.query.js';

export interface SpeechTaskEntry {
  /** `forstaa.bekrefte`; the same in every language. */
  key: string;
  /** The first part of the key: one ladder across the levels. The client names it. */
  line: string;
  level: string;
  title: string;
  /** It has no written half. */
  spokenOnly: boolean;
  /** Where the level comes from, as recorded in the map (`L 18; C 41`). */
  source: string | null;
  /** Samples in the asked language — never an answer key. */
  phrases: string[];
}

export interface SpeechTaskMap {
  language: string;
  locale: string;
  tasks: SpeechTaskEntry[];
}

/** The rows change only by a seed run. */
const TTL_SECONDS = 10 * 60;

const cacheKey = (language: string, locale: string) =>
  `content:speech-tasks:${language}:${locale}`;

/**
 * The platform's speech task map (plan 103, step 4). The tasks are the same for every language;
 * the phrases are the language's own, and a language without them gets an empty list. A school's
 * own tasks are added when a school is named, and are never cached: its authors edit them.
 */
@QueryHandler(GetSpeechTasksQuery)
export class GetSpeechTasksHandler implements IQueryHandler<GetSpeechTasksQuery, SpeechTaskMap> {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_SERVICE) private readonly cache: ICacheService,
  ) {}

  async execute(query: GetSpeechTasksQuery): Promise<SpeechTaskMap> {
    const platform = await this.platformMap(query);
    if (query.schoolId === null) return platform;

    const own = await this.prisma.canDoDescriptor.findMany({
      where: { key: { not: null }, ownerSchoolId: query.schoolId, deletedAt: null },
      orderBy: { position: 'asc' },
      include: { localizations: true },
    });
    const tasks = own.flatMap((row): SpeechTaskEntry[] => {
      const title =
        row.localizations.find((l) => l.language === platform.locale) ??
        row.localizations.find((l) => l.language === 'en') ??
        row.localizations[0];
      if (!row.key || !title) return [];
      return [
        {
          key: row.key,
          line: 'egen',
          level: row.cefrLevel,
          title: title.text,
          spokenOnly: row.spokenOnly,
          source: null,
          phrases: [],
        },
      ];
    });
    return { ...platform, tasks: [...platform.tasks, ...tasks] };
  }

  private async platformMap(query: GetSpeechTasksQuery): Promise<SpeechTaskMap> {
    const language = query.language.toLowerCase();
    const locale = normaliseCatalogLocale(query.locale);
    const key = cacheKey(language, locale);
    const cached = await this.cache.get<SpeechTaskMap>(key);
    if (cached !== null) return cached;

    const rows = await this.prisma.canDoDescriptor.findMany({
      where: { key: { not: null }, ownerSchoolId: null, deletedAt: null },
      orderBy: { position: 'asc' },
      include: {
        localizations: { where: { language: { in: catalogLocales(locale) } } },
        phrases: { where: { language }, orderBy: { position: 'asc' } },
      },
    });

    const tasks = rows.flatMap((row): SpeechTaskEntry[] => {
      const title =
        row.localizations.find((l) => l.language === locale) ??
        row.localizations.find((l) => l.language === 'en');
      if (!row.key || !row.line || !title) return [];
      return [
        {
          key: row.key,
          line: row.line,
          level: row.cefrLevel,
          title: title.text,
          spokenOnly: row.spokenOnly,
          source: row.source,
          phrases: row.phrases.map((p) => p.phrase),
        },
      ];
    });

    const map: SpeechTaskMap = { language, locale, tasks };
    await this.cache.set(key, map, TTL_SECONDS);
    return map;
  }
}
