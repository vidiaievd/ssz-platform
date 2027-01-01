import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { PrismaModule } from '../../infrastructure/database/prisma.module.js';
import { InternalAuthGuard } from '../internal/internal-auth.guard.js';
import { LEARNER_CARD_READER } from './application/ports/learner-card-reader.port.js';
import { GetLearnerProfileHandler } from './application/queries/get-learner-profile.handler.js';
import { LearnerCardPrismaReader } from './infrastructure/learner-card.prisma.reader.js';
import { InternalLearnerProfileController } from './presentation/internal-learner-profile.controller.js';

/** What a learner knows, computed on reading (plan 105). Sound cards come through the query bus. */
@Module({
  imports: [CqrsModule, PrismaModule],
  controllers: [InternalLearnerProfileController],
  providers: [
    InternalAuthGuard,
    GetLearnerProfileHandler,
    { provide: LEARNER_CARD_READER, useClass: LearnerCardPrismaReader },
  ],
})
export class LearnerProfileModule {}
