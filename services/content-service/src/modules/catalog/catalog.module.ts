import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { CATALOG_LANGUAGES_READER } from './application/ports/catalog-languages.reader.js';
import { GetCatalogLanguagesHandler } from './application/queries/catalog-languages/catalog-languages.handler.js';
import { CatalogLanguagesPrismaReader } from './infrastructure/persistence/catalog-languages.prisma.reader.js';
import { CatalogController } from './presentation/controllers/catalog.controller.js';

// What the platform offers to study, read before any course is chosen (plan 97, step 7a).
@Module({
  imports: [CqrsModule],
  controllers: [CatalogController],
  providers: [
    GetCatalogLanguagesHandler,
    { provide: CATALOG_LANGUAGES_READER, useClass: CatalogLanguagesPrismaReader },
  ],
})
export class CatalogModule {}
