import { Inject, Logger } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CACHE_SERVICE,
  type ICacheService,
} from '../../../../../shared/application/ports/cache.port.js';
import {
  CATALOG_LANGUAGES_READER,
  type CatalogLanguage,
  type ICatalogLanguagesReader,
} from '../../ports/catalog-languages.reader.js';
import { GetCatalogLanguagesQuery } from './catalog-languages.query.js';

export const CATALOG_LANGUAGES_CACHE_KEY = 'catalog:languages';
const CATALOG_LANGUAGES_TTL_SECONDS = 10 * 60;

/**
 * What a learner may pick as a studied language in onboarding (plan 97, Р14): only languages a
 * public course is published in — the list is data, not a constant. Cached 10 minutes; a newly
 * published language shows up within that. Redis is a nicety: unreadable or unwritable, the
 * database answers.
 */
@QueryHandler(GetCatalogLanguagesQuery)
export class GetCatalogLanguagesHandler implements IQueryHandler<
  GetCatalogLanguagesQuery,
  CatalogLanguage[]
> {
  private readonly logger = new Logger(GetCatalogLanguagesHandler.name);

  constructor(
    @Inject(CATALOG_LANGUAGES_READER) private readonly reader: ICatalogLanguagesReader,
    @Inject(CACHE_SERVICE) private readonly cache: ICacheService,
  ) {}

  async execute(): Promise<CatalogLanguage[]> {
    const cached = await this.cache.get<CatalogLanguage[]>(CATALOG_LANGUAGES_CACHE_KEY).catch((err) => {
      this.logger.warn(`Catalog languages cache unreadable: ${(err as Error).message}`);
      return null;
    });
    if (cached !== null) return cached;

    const languages = await this.reader.read();
    await this.cache
      .set(CATALOG_LANGUAGES_CACHE_KEY, languages, CATALOG_LANGUAGES_TTL_SECONDS)
      .catch((err) => this.logger.warn(`Catalog languages not cached: ${(err as Error).message}`));
    return languages;
  }
}
