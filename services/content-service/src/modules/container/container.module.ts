import { Module, OnModuleInit, Inject } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { EntityResolverRegistry } from '../../shared/access-control/infrastructure/registry/entity-resolver-registry.js';
import { TaggableEntityType } from '../../shared/access-control/domain/types/taggable-entity-type.js';
import type { IContainerRepository } from './domain/repositories/container.repository.interface.js';

// Infrastructure — Prisma repositories
import { PrismaContainerRepository } from './infrastructure/persistence/prisma-container.repository.js';
import { PrismaContainerCatalogReader } from './infrastructure/persistence/prisma-container-catalog.reader.js';
import { CONTAINER_CATALOG_READER } from './domain/repositories/container-catalog.reader.interface.js';
import { PrismaContainerVersionRepository } from './infrastructure/persistence/prisma-container-version.repository.js';
import { PrismaContainerItemRepository } from './infrastructure/persistence/prisma-container-item.repository.js';
import { PrismaContainerLocalizationRepository } from './infrastructure/persistence/prisma-container-localization.repository.js';
import { PrismaContainerSectionRepository } from './infrastructure/persistence/prisma-container-section.repository.js';

// DI tokens
import { CONTAINER_REPOSITORY } from './domain/repositories/container.repository.interface.js';
import { CONTAINER_VERSION_REPOSITORY } from './domain/repositories/container-version.repository.interface.js';
import { CONTAINER_ITEM_REPOSITORY } from './domain/repositories/container-item.repository.interface.js';
import { CONTAINER_LOCALIZATION_REPOSITORY } from './domain/repositories/container-localization.repository.interface.js';
import { CONTAINER_SECTION_REPOSITORY } from './domain/repositories/container-section.repository.interface.js';

// Command handlers
import { CreateContainerHandler } from './application/commands/create-container/create-container.handler.js';
import { SetContainerReviewSettingsHandler } from './application/commands/set-review-settings/set-container-review-settings.handler.js';
import { SetContainerMaintenanceStatusHandler } from './application/commands/set-maintenance-status/set-container-maintenance-status.handler.js';
import { GetContainerReviewSettingsHandler } from './application/queries/get-review-settings/get-container-review-settings.handler.js';
import { SetContainerReviewAiPolicyHandler } from './application/commands/set-review-ai-policy/set-container-review-ai-policy.handler.js';
import { GetContainerReviewAiPolicyHandler } from './application/queries/get-review-ai-policy/get-container-review-ai-policy.handler.js';
import { ExerciseTemplateModule } from '../exercise-template/exercise-template.module.js';
import { SetContainerCoverageRecipeHandler } from './application/commands/set-coverage-recipe/set-container-coverage-recipe.handler.js';
import { GetContainerCoverageRecipeHandler } from './application/queries/get-coverage-recipe/get-container-coverage-recipe.handler.js';
import { CoverageRecipeModule } from '../coverage-recipe/coverage-recipe.module.js';
import { CoverageRecipeResolver } from './application/services/coverage-recipe-resolver.service.js';
import { UpdateContainerHandler } from './application/commands/update-container/update-container.handler.js';
import { DeleteContainerHandler } from './application/commands/delete-container/delete-container.handler.js';
import { ArchiveContainerHandler } from './application/commands/archive-container/archive-container.handler.js';
import { RestoreContainerHandler } from './application/commands/restore-container/restore-container.handler.js';
import { UnpublishVersionHandler } from './application/commands/unpublish-version/unpublish-version.handler.js';
import { PublishVersionHandler } from './application/commands/publish-version/publish-version.handler.js';
import { RollbackToVersionHandler } from './application/commands/rollback-to-version/rollback-to-version.handler.js';
import { CreateDraftFromPublishedHandler } from './application/commands/create-draft-from-published/create-draft-from-published.handler.js';
import { CancelDraftHandler } from './application/commands/cancel-draft/cancel-draft.handler.js';
import { ArchiveVersionHandler } from './application/commands/archive-version/archive-version.handler.js';
import { AddContainerItemHandler } from './application/commands/add-container-item/add-container-item.handler.js';
import { UpdateContainerItemHandler } from './application/commands/update-container-item/update-container-item.handler.js';
import { RemoveContainerItemHandler } from './application/commands/remove-container-item/remove-container-item.handler.js';
import { ReorderContainerItemsHandler } from './application/commands/reorder-container-items/reorder-container-items.handler.js';
import { DuplicateContainerItemHandler } from './application/commands/duplicate-container-item/duplicate-container-item.handler.js';
import { MoveContainerItemHandler } from './application/commands/move-container-item/move-container-item.handler.js';
import { CreateLocalizationHandler } from './application/commands/create-localization/create-localization.handler.js';
import { UpdateLocalizationHandler } from './application/commands/update-localization/update-localization.handler.js';
import { DeleteLocalizationHandler } from './application/commands/delete-localization/delete-localization.handler.js';
import { CreateSectionHandler } from './application/commands/create-section/create-section.handler.js';
import { RenameSectionHandler } from './application/commands/rename-section/rename-section.handler.js';
import { ReorderSectionsHandler } from './application/commands/reorder-sections/reorder-sections.handler.js';
import { DeleteSectionHandler } from './application/commands/delete-section/delete-section.handler.js';

// Query handlers
import { GetContainerHandler } from './application/queries/get-container/get-container.handler.js';
import { GetContainersHandler } from './application/queries/get-containers/get-containers.handler.js';
import { GetContainerBySlugHandler } from './application/queries/get-container-by-slug/get-container-by-slug.handler.js';
import { GetContainerVersionsHandler } from './application/queries/get-container-versions/get-container-versions.handler.js';
import { GetContainerVersionHandler } from './application/queries/get-container-version/get-container-version.handler.js';
import { GetVersionItemsHandler } from './application/queries/get-version-items/get-version-items.handler.js';
import { GetVersionSectionsHandler } from './application/queries/get-version-sections/get-version-sections.handler.js';
import { GetCurriculumTreeHandler } from './application/queries/get-curriculum-tree/get-curriculum-tree.handler.js';
import { GetCourseOutlineHandler } from './application/queries/get-course-outline/get-course-outline.handler.js';
import { GetContainerActivityHandler } from './application/queries/get-container-activity/get-container-activity.handler.js';
import { GetContainerCoverageHandler } from './application/queries/get-container-coverage/get-container-coverage.handler.js';
import { GetSpeechTaskSummaryHandler } from './application/queries/get-speech-task-summary/get-speech-task-summary.handler.js';
import { GetAtomCoverageHandler } from './application/queries/get-atom-coverage/get-atom-coverage.handler.js';
import { GetPublishStatesHandler } from './application/queries/get-publish-states/get-publish-states.handler.js';
import { GetContainerTagsHandler } from './application/queries/get-container-tags/get-container-tags.handler.js';
import { GetFreeLessonCountsHandler } from './application/queries/get-free-lesson-counts/get-free-lesson-counts.handler.js';
import { PublishStateReader } from './application/services/publish-state.reader.js';
import { EXERCISE_DRAFT_PROMOTER } from './application/ports/exercise-draft-promoter.port.js';
import { CONTAINER_ITEM_DUPLICATOR } from './application/ports/container-item-duplicator.port.js';
import { CONTAINER_ITEM_MOVER } from './application/ports/container-item-mover.port.js';
import { CONTAINER_TAG_READER } from './application/ports/container-tag-reader.port.js';
import { COURSE_FREE_LESSON_READER } from './application/ports/course-free-lesson-reader.port.js';
import { PrismaExerciseDraftPromoter } from './infrastructure/persistence/prisma-exercise-draft-promoter.js';
import { PrismaContainerItemDuplicator } from './infrastructure/persistence/prisma-container-item-duplicator.js';
import { PrismaContainerItemMover } from './infrastructure/persistence/prisma-container-item-mover.js';
import { PrismaContainerTagReader } from './infrastructure/persistence/prisma-container-tag-reader.js';
import { PrismaCourseFreeLessonReader } from './infrastructure/persistence/prisma-course-free-lesson-reader.js';

// Controllers
import { ContainerController } from './presentation/controllers/container.controller.js';
import { ContainerVersionController } from './presentation/controllers/container-version.controller.js';
import { ContainerItemController } from './presentation/controllers/container-item.controller.js';
import { ContainerSectionController } from './presentation/controllers/container-section.controller.js';

const CommandHandlers = [
  CreateContainerHandler,
  UpdateContainerHandler,
  SetContainerReviewSettingsHandler,
  SetContainerMaintenanceStatusHandler,
  SetContainerReviewAiPolicyHandler,
  SetContainerCoverageRecipeHandler,
  DeleteContainerHandler,
  ArchiveContainerHandler,
  RestoreContainerHandler,
  UnpublishVersionHandler,
  PublishVersionHandler,
  RollbackToVersionHandler,
  CreateDraftFromPublishedHandler,
  CancelDraftHandler,
  ArchiveVersionHandler,
  AddContainerItemHandler,
  UpdateContainerItemHandler,
  RemoveContainerItemHandler,
  ReorderContainerItemsHandler,
  DuplicateContainerItemHandler,
  MoveContainerItemHandler,
  CreateLocalizationHandler,
  UpdateLocalizationHandler,
  DeleteLocalizationHandler,
  CreateSectionHandler,
  RenameSectionHandler,
  ReorderSectionsHandler,
  DeleteSectionHandler,
];

const QueryHandlers = [
  GetContainerHandler,
  GetContainerReviewSettingsHandler,
  GetContainerReviewAiPolicyHandler,
  GetContainerCoverageRecipeHandler,
  GetContainersHandler,
  GetContainerBySlugHandler,
  GetContainerVersionsHandler,
  GetContainerVersionHandler,
  GetVersionItemsHandler,
  GetVersionSectionsHandler,
  GetCurriculumTreeHandler,
  GetCourseOutlineHandler,
  GetPublishStatesHandler,
  GetContainerActivityHandler,
  GetContainerCoverageHandler,
  GetAtomCoverageHandler,
  GetSpeechTaskSummaryHandler,
  GetContainerTagsHandler,
  GetFreeLessonCountsHandler,
];

@Module({
  imports: [CqrsModule, CoverageRecipeModule, ExerciseTemplateModule],
  controllers: [
    ContainerController,
    ContainerVersionController,
    ContainerItemController,
    ContainerSectionController,
  ],
  providers: [
    // Repository bindings
    { provide: CONTAINER_REPOSITORY, useClass: PrismaContainerRepository },
    { provide: CONTAINER_CATALOG_READER, useClass: PrismaContainerCatalogReader },
    { provide: CONTAINER_VERSION_REPOSITORY, useClass: PrismaContainerVersionRepository },
    { provide: CONTAINER_ITEM_REPOSITORY, useClass: PrismaContainerItemRepository },
    { provide: CONTAINER_LOCALIZATION_REPOSITORY, useClass: PrismaContainerLocalizationRepository },
    { provide: CONTAINER_SECTION_REPOSITORY, useClass: PrismaContainerSectionRepository },
    { provide: EXERCISE_DRAFT_PROMOTER, useClass: PrismaExerciseDraftPromoter },
    { provide: CONTAINER_ITEM_DUPLICATOR, useClass: PrismaContainerItemDuplicator },
    { provide: CONTAINER_ITEM_MOVER, useClass: PrismaContainerItemMover },
    { provide: CONTAINER_TAG_READER, useClass: PrismaContainerTagReader },
    { provide: COURSE_FREE_LESSON_READER, useClass: PrismaCourseFreeLessonReader },

    // Read-model services
    PublishStateReader,
    CoverageRecipeResolver,

    // CQRS handlers
    ...CommandHandlers,
    ...QueryHandlers,
  ],
})
export class ContainerModule implements OnModuleInit {
  constructor(
    private readonly registry: EntityResolverRegistry,
    @Inject(CONTAINER_REPOSITORY) private readonly containerRepo: IContainerRepository,
  ) {}

  onModuleInit(): void {
    this.registry.register(TaggableEntityType.CONTAINER, async (id) => {
      const container = await this.containerRepo.findById(id);
      if (!container) return null;
      return {
        id: container.id,
        entityType: TaggableEntityType.CONTAINER,
        ownerUserId: container.ownerUserId,
        ownerSchoolId: container.ownerSchoolId,
        visibility: container.visibility,
        deletedAt: container.deletedAt,
        title: container.title,
        accessTier: container.accessTier,
      };
    });
  }
}
