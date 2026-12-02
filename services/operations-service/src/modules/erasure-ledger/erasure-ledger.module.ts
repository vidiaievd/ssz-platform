import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { OpenErasureHandler } from './application/commands/open-erasure.handler.js';
import { RecordErasureReportHandler } from './application/commands/record-erasure-report.handler.js';
import { GetErasureHandler, ListErasuresHandler } from './application/queries/erasure-queries.handler.js';
import { ERASURE_REPOSITORY } from './domain/erasure.repository.js';
import { AdminErasuresController } from './presentation/controllers/admin-erasures.controller.js';
import { ErasurePrismaRepository } from './infrastructure/persistence/erasure.prisma.repository.js';
import { ErasureUserDeletedConsumer } from './presentation/events/erasure-user-deleted.consumer.js';
import { UserErasedConsumer } from './presentation/events/user-erased.consumer.js';

/** The erasure ledger (plan 96, step 16): who confirmed `auth.user.deleted`; admin reads (step 17). */
@Module({
  imports: [CqrsModule],
  controllers: [AdminErasuresController],
  providers: [
    ListErasuresHandler,
    GetErasureHandler,
    OpenErasureHandler,
    RecordErasureReportHandler,
    ErasureUserDeletedConsumer,
    UserErasedConsumer,
    { provide: ERASURE_REPOSITORY, useClass: ErasurePrismaRepository },
  ],
})
export class ErasureLedgerModule {}
