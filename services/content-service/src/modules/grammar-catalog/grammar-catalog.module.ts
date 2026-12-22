import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { GetGrammarCatalogHandler } from './application/queries/get-grammar-catalog/get-grammar-catalog.handler.js';
import { GrammarCatalogController } from './presentation/controllers/grammar-catalog.controller.js';

// The platform's grammar atom catalogue (plan 101, step 9).
@Module({
  imports: [CqrsModule],
  controllers: [GrammarCatalogController],
  providers: [GetGrammarCatalogHandler],
})
export class GrammarCatalogModule {}
