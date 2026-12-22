import { Module, OnModuleInit, Inject } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { EntityResolverRegistry } from '../../shared/access-control/infrastructure/registry/entity-resolver-registry.js';
import { TaggableEntityType } from '../../shared/access-control/domain/types/taggable-entity-type.js';
import type { IGrammarRuleRepository } from './domain/repositories/grammar-rule.repository.interface.js';

// Infrastructure — Prisma repositories
import { PrismaGrammarRuleRepository } from './infrastructure/persistence/prisma-grammar-rule.repository.js';
import { PrismaGrammarRuleExplanationRepository } from './infrastructure/persistence/prisma-grammar-rule-explanation.repository.js';
import { PrismaGrammarRuleExercisePoolRepository } from './infrastructure/persistence/prisma-grammar-rule-exercise-pool.repository.js';
import { PrismaGrammarRuleCompareExampleRepository } from './infrastructure/persistence/prisma-grammar-rule-compare-example.repository.js';
import { PrismaGrammarRuleQuickCheckRepository } from './infrastructure/persistence/prisma-grammar-rule-quick-check.repository.js';
import { PrismaGrammarRuleAtomRepository } from './infrastructure/persistence/prisma-grammar-rule-atom.repository.js';
import { PrismaExerciseRepository } from '../exercise/infrastructure/persistence/prisma-exercise.repository.js';

// DI tokens
import { GRAMMAR_RULE_REPOSITORY } from './domain/repositories/grammar-rule.repository.interface.js';
import { GRAMMAR_RULE_EXPLANATION_REPOSITORY } from './domain/repositories/grammar-rule-explanation.repository.interface.js';
import { GRAMMAR_RULE_EXERCISE_POOL_REPOSITORY } from './domain/repositories/grammar-rule-exercise-pool.repository.interface.js';
import { GRAMMAR_RULE_COMPARE_EXAMPLE_REPOSITORY } from './domain/repositories/grammar-rule-compare-example.repository.interface.js';
import { GRAMMAR_RULE_QUICK_CHECK_REPOSITORY } from './domain/repositories/grammar-rule-quick-check.repository.interface.js';
import { GRAMMAR_RULE_ATOM_REPOSITORY } from './domain/repositories/grammar-rule-atom.repository.interface.js';
import { EXERCISE_REPOSITORY } from '../exercise/domain/repositories/exercise.repository.interface.js';

// Command handlers
import { CreateGrammarRuleHandler } from './application/commands/create-grammar-rule/create-grammar-rule.handler.js';
import { UpdateGrammarRuleHandler } from './application/commands/update-grammar-rule/update-grammar-rule.handler.js';
import { DeleteGrammarRuleHandler } from './application/commands/delete-grammar-rule/delete-grammar-rule.handler.js';
import { CreateExplanationHandler } from './application/commands/create-explanation/create-explanation.handler.js';
import { UpdateExplanationHandler } from './application/commands/update-explanation/update-explanation.handler.js';
import { PublishExplanationHandler } from './application/commands/publish-explanation/publish-explanation.handler.js';
import { DeleteExplanationHandler } from './application/commands/delete-explanation/delete-explanation.handler.js';
import { SetCompareExamplesHandler } from './application/commands/set-compare-examples/set-compare-examples.handler.js';
import { SetQuickCheckHandler } from './application/commands/set-quick-check/set-quick-check.handler.js';
import { AddPoolEntryHandler } from './application/commands/add-pool-entry/add-pool-entry.handler.js';
import { UpdatePoolEntryHandler } from './application/commands/update-pool-entry/update-pool-entry.handler.js';
import { RemovePoolEntryHandler } from './application/commands/remove-pool-entry/remove-pool-entry.handler.js';
import { ReorderPoolHandler } from './application/commands/reorder-pool/reorder-pool.handler.js';
import { CreateAtomHandler } from './application/commands/create-atom/create-atom.handler.js';
import { UpdateAtomHandler } from './application/commands/update-atom/update-atom.handler.js';
import { DeleteAtomHandler } from './application/commands/delete-atom/delete-atom.handler.js';
import { ReorderAtomsHandler } from './application/commands/reorder-atoms/reorder-atoms.handler.js';
import { MoveAtomHandler } from './application/commands/move-atom/move-atom.handler.js';
import { SetCatalogLinkHandler } from './application/commands/set-catalog-link/set-catalog-link.handler.js';

// Query handlers
import { GetGrammarRulesHandler } from './application/queries/get-grammar-rules/get-grammar-rules.handler.js';
import { GetGrammarRuleHandler } from './application/queries/get-grammar-rule/get-grammar-rule.handler.js';
import { GetGrammarRuleExplanationsHandler } from './application/queries/get-grammar-rule-explanations/get-grammar-rule-explanations.handler.js';
import { GetGrammarRuleExplanationHandler } from './application/queries/get-grammar-rule-explanation/get-grammar-rule-explanation.handler.js';
import { GetBestExplanationHandler } from './application/queries/get-best-explanation/get-best-explanation.handler.js';
import { GetPoolEntriesHandler } from './application/queries/get-pool-entries/get-pool-entries.handler.js';
import { GetRandomPoolExerciseHandler } from './application/queries/get-random-pool-exercise/get-random-pool-exercise.handler.js';
import { GetPoolExerciseIdsHandler } from './application/queries/get-pool-exercise-ids/get-pool-exercise-ids.handler.js';
import { GetExerciseRuleLinksHandler } from './application/queries/get-exercise-rule-links/get-exercise-rule-links.handler.js';
import { GetAtomsHandler } from './application/queries/get-atoms/get-atoms.handler.js';

// Controller
import { GrammarRuleController } from './presentation/controllers/grammar-rule.controller.js';

const CommandHandlers = [
  CreateGrammarRuleHandler,
  UpdateGrammarRuleHandler,
  DeleteGrammarRuleHandler,
  CreateExplanationHandler,
  UpdateExplanationHandler,
  PublishExplanationHandler,
  DeleteExplanationHandler,
  SetCompareExamplesHandler,
  SetQuickCheckHandler,
  AddPoolEntryHandler,
  UpdatePoolEntryHandler,
  RemovePoolEntryHandler,
  ReorderPoolHandler,
  CreateAtomHandler,
  UpdateAtomHandler,
  DeleteAtomHandler,
  ReorderAtomsHandler,
  MoveAtomHandler,
  SetCatalogLinkHandler,
];

const QueryHandlers = [
  GetGrammarRulesHandler,
  GetGrammarRuleHandler,
  GetGrammarRuleExplanationsHandler,
  GetGrammarRuleExplanationHandler,
  GetBestExplanationHandler,
  GetPoolEntriesHandler,
  GetRandomPoolExerciseHandler,
  GetPoolExerciseIdsHandler,
  GetExerciseRuleLinksHandler,
  GetAtomsHandler,
];

@Module({
  imports: [CqrsModule],
  controllers: [GrammarRuleController],
  providers: [
    // Repository bindings
    { provide: GRAMMAR_RULE_REPOSITORY, useClass: PrismaGrammarRuleRepository },
    {
      provide: GRAMMAR_RULE_EXPLANATION_REPOSITORY,
      useClass: PrismaGrammarRuleExplanationRepository,
    },
    {
      provide: GRAMMAR_RULE_EXERCISE_POOL_REPOSITORY,
      useClass: PrismaGrammarRuleExercisePoolRepository,
    },
    {
      provide: GRAMMAR_RULE_COMPARE_EXAMPLE_REPOSITORY,
      useClass: PrismaGrammarRuleCompareExampleRepository,
    },
    {
      provide: GRAMMAR_RULE_QUICK_CHECK_REPOSITORY,
      useClass: PrismaGrammarRuleQuickCheckRepository,
    },
    { provide: GRAMMAR_RULE_ATOM_REPOSITORY, useClass: PrismaGrammarRuleAtomRepository },
    { provide: EXERCISE_REPOSITORY, useClass: PrismaExerciseRepository },

    // CQRS handlers
    ...CommandHandlers,
    ...QueryHandlers,
  ],
})
export class GrammarRuleModule implements OnModuleInit {
  constructor(
    private readonly registry: EntityResolverRegistry,
    @Inject(GRAMMAR_RULE_REPOSITORY) private readonly grammarRuleRepo: IGrammarRuleRepository,
  ) {}

  onModuleInit(): void {
    this.registry.register(TaggableEntityType.GRAMMAR_RULE, async (id) => {
      const rule = await this.grammarRuleRepo.findById(id);
      if (!rule) return null;
      return {
        id: rule.id,
        entityType: TaggableEntityType.GRAMMAR_RULE,
        ownerUserId: rule.ownerUserId,
        ownerSchoolId: rule.ownerSchoolId,
        visibility: rule.visibility,
        deletedAt: rule.deletedAt,
        title: rule.title,
      };
    });
  }
}
