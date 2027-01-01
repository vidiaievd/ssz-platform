import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { ProsodyModule } from '../prosody/prosody.module.js';
import { InternalController } from './presentation/controllers/internal.controller.js';
import { GetExpandedModuleHandler } from './application/queries/get-expanded-module/get-expanded-module.handler.js';
import { GetGlossarySuggestionsHandler } from './application/queries/get-glossary-suggestions/get-glossary-suggestions.handler.js';
import { GetPreflightHandler } from './application/queries/get-preflight/get-preflight.handler.js';
import { GetLeafItemsHandler } from '../container/application/queries/get-leaf-items/get-leaf-items.handler.js';
import { GetModuleReaderStructureHandler } from './application/queries/get-module-reader-structure/get-module-reader-structure.handler.js';
import { GetReadableWordHandler } from './application/queries/get-readable-word/get-readable-word.handler.js';
import { GetWordLevelsHandler } from './application/queries/get-word-levels/get-word-levels.handler.js';
import { GetMediaInUseHandler } from './application/queries/get-media-in-use/get-media-in-use.handler.js';
import { GetExercisePlacementHandler } from './application/queries/get-exercise-placement/get-exercise-placement.handler.js';
import {
  GetAssistGrammarRuleHandler,
  GetAssistUnitMaterialHandler,
  LookupAssistWordHandler,
} from './application/queries/assist-material/assist-material.handler.js';
import { GetGrammarAtomCatalogHandler } from './application/queries/grammar-atom-catalog/grammar-atom-catalog.handler.js';
import { GetSoundAtomCatalogHandler } from './application/queries/sound-atom-catalog/sound-atom-catalog.handler.js';
import { GetSoundAtomDrillHandler } from './application/queries/sound-atom-drill/sound-atom-drill.handler.js';
import { CourseNarrationService } from './application/narration/course-narration.service.js';
import { MEDIA_NARRATION_CLIENT } from './application/narration/media-narration.port.js';
import { HttpMediaNarrationClient } from './infrastructure/http-media-narration.client.js';
import { LESSON_CONTENT_VARIANT_REPOSITORY } from '../lesson/domain/repositories/lesson-content-variant.repository.interface.js';
import { PrismaLessonContentVariantRepository } from '../lesson/infrastructure/persistence/prisma-lesson-content-variant.repository.js';

// Aggregates service-to-service-only routes (GET /internal/*) behind
// InternalAuthGuard. Most query handlers are registered by their owning feature
// modules (ContentRelationModule, GrammarRuleModule, CanDoModule); handlers
// exclusive to the internal aggregate view are registered here.
@Module({
  imports: [CqrsModule, PrismaModule, ProsodyModule],
  controllers: [InternalController],
  providers: [
    GetExpandedModuleHandler,
    GetGlossarySuggestionsHandler,
    GetPreflightHandler,
    GetLeafItemsHandler,
    GetModuleReaderStructureHandler,
    GetExercisePlacementHandler,
    GetMediaInUseHandler,
    GetReadableWordHandler,
    GetWordLevelsHandler,
    GetAssistUnitMaterialHandler,
    GetAssistGrammarRuleHandler,
    LookupAssistWordHandler,
    GetGrammarAtomCatalogHandler,
    GetSoundAtomCatalogHandler,
    GetSoundAtomDrillHandler,
    CourseNarrationService,
    { provide: MEDIA_NARRATION_CLIENT, useClass: HttpMediaNarrationClient },
    { provide: LESSON_CONTENT_VARIANT_REPOSITORY, useClass: PrismaLessonContentVariantRepository },
  ],
})
export class InternalModule {}
