import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { EnrollmentsModule } from '../enrollments/enrollments.module.js';
import { ProgressModule } from '../progress/progress.module.js';
import { SRS_REPOSITORY } from './domain/repositories/srs-repository.interface.js';
import { ATOM_FLAG_LOG } from './domain/repositories/atom-flag-log.interface.js';
import { ATOM_ADDRESS_BOOK } from './domain/repositories/atom-address-book.interface.js';
import { SRS_SCHEDULER } from './application/ports/srs-scheduler.port.js';
import { SRS_LIMITS_POLICY } from './application/ports/srs-limits-policy.port.js';
import { CLOCK, SystemClock } from '../../shared/application/ports/clock.port.js';

// Infrastructure
import { FsrsScheduler } from './infrastructure/scheduler/fsrs-scheduler.js';
import { RedisSrsLimitsPolicy } from './infrastructure/cache/redis-srs-limits-policy.js';
import { RedisReviewIdempotencyService } from './infrastructure/cache/redis-review-idempotency.service.js';
import { PrismaSrsRepository } from './infrastructure/persistence/prisma-srs.repository.js';
import { PrismaAtomFlagLog } from './infrastructure/persistence/prisma-atom-flag.log.js';
import { PrismaAtomAddressBook } from './infrastructure/persistence/prisma-atom-address.book.js';

// Command handlers
import { IntroduceCardHandler } from './application/commands/introduce-card.handler.js';
import { ReviewCardHandler } from './application/commands/review-card.handler.js';
import { SuspendCardHandler } from './application/commands/suspend-card.handler.js';
import { UnsuspendCardHandler } from './application/commands/unsuspend-card.handler.js';
import { PruneGapCardsHandler } from './application/commands/prune-gap-cards.handler.js';
import { BulkIntroduceFromVocabularyListHandler } from './application/commands/bulk-introduce-from-vocabulary-list.handler.js';
import { ApplyPlacementHandler } from './application/commands/apply-placement/apply-placement.handler.js';
import { ApplyFlaggedAtomsHandler } from './application/commands/apply-flagged-atoms.handler.js';
import { KeepFlaggedAtomsNearHandler } from './application/commands/keep-flagged-atoms-near.handler.js';
import { AddReachedAtomHandler } from './application/commands/add-reached-atom.handler.js';

// Query handlers
import { GetDueCardsHandler } from './application/queries/get-due-cards.handler.js';
import { GetCardByIdHandler } from './application/queries/get-card-by-id.handler.js';
import { GetUserSrsStatsHandler } from './application/queries/get-user-srs-stats.handler.js';
import { GetCardStatesHandler } from './application/queries/get-card-states.handler.js';
import { GetVocabularyReplicaHandler } from './application/queries/get-vocabulary-replica.handler.js';
import { GetGrammarRuleMasteryHandler } from './application/queries/get-grammar-rule-mastery.handler.js';
import { GetContentMasteryHandler } from './application/queries/get-content-mastery.handler.js';
import { GetDueGrammarRulesHandler } from './application/queries/get-due-grammar-rules.handler.js';
import { GetGrammarRuleReviewHandler } from './application/queries/get-grammar-rule-review.handler.js';
import { GetLearnerGrammarAtomsHandler } from './application/queries/get-learner-grammar-atoms.handler.js';
import { GetLearnerSoundAtomsHandler } from './application/queries/get-learner-sound-atoms.handler.js';

// Services
import { GrammarRuleMasteryService } from './application/services/grammar-rule-mastery.service.js';
import { AtomTrackResolverService } from './application/services/atom-track-resolver.service.js';

// Presentation
import { SrsController } from './presentation/srs.controller.js';
import { MasteryController } from './presentation/mastery.controller.js';

const CommandHandlers = [
  IntroduceCardHandler,
  ReviewCardHandler,
  SuspendCardHandler,
  UnsuspendCardHandler,
  PruneGapCardsHandler,
  BulkIntroduceFromVocabularyListHandler,
  ApplyPlacementHandler,
  ApplyFlaggedAtomsHandler,
  KeepFlaggedAtomsNearHandler,
  AddReachedAtomHandler,
];

const QueryHandlers = [
  GetDueCardsHandler,
  GetCardByIdHandler,
  GetUserSrsStatsHandler,
  GetCardStatesHandler,
  GetVocabularyReplicaHandler,
  GetGrammarRuleMasteryHandler,
  GetContentMasteryHandler,
  GetDueGrammarRulesHandler,
  GetGrammarRuleReviewHandler,
  GetLearnerGrammarAtomsHandler,
  GetLearnerSoundAtomsHandler,
];

@Module({
  // Enrollments and progress feed "which grammar atoms has this learner reached" (plan 85).
  imports: [CqrsModule, PrismaModule, EnrollmentsModule, ProgressModule],
  controllers: [SrsController, MasteryController],
  providers: [
    { provide: SRS_REPOSITORY, useClass: PrismaSrsRepository },
    { provide: ATOM_FLAG_LOG, useClass: PrismaAtomFlagLog },
    { provide: ATOM_ADDRESS_BOOK, useClass: PrismaAtomAddressBook },
    { provide: SRS_SCHEDULER, useClass: FsrsScheduler },
    { provide: SRS_LIMITS_POLICY, useClass: RedisSrsLimitsPolicy },
    { provide: CLOCK, useClass: SystemClock },
    RedisReviewIdempotencyService,
    GrammarRuleMasteryService,
    AtomTrackResolverService,
    ...CommandHandlers,
    ...QueryHandlers,
  ],
  // Export command handlers so EventsModule consumers can dispatch SRS commands.
  // Export services/repos so CanDoModule can build the course-mastery roll-up.
  exports: [
    IntroduceCardHandler,
    ReviewCardHandler,
    BulkIntroduceFromVocabularyListHandler,
    ApplyFlaggedAtomsHandler,
    GrammarRuleMasteryService,
    SRS_REPOSITORY,
    ATOM_ADDRESS_BOOK,
    SRS_SCHEDULER,
    CLOCK,
  ],
})
export class SrsModule {}
