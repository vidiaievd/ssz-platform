import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { OpenErasureHandler } from './application/commands/open-erasure.handler.js';
import { RecordErasureReportHandler } from './application/commands/record-erasure-report.handler.js';
import { ERASURE_REPOSITORY } from './domain/erasure.repository.js';
import { ErasurePrismaRepository } from './infrastructure/persistence/erasure.prisma.repository.js';
import { ErasureUserDeletedConsumer } from './presentation/events/erasure-user-deleted.consumer.js';
import { UserErasedConsumer } from './presentation/events/user-erased.consumer.js';

/**
 * The erasure ledger (plan 96, step 16): who confirmed `auth.user.deleted`. Reads for the admin panel
 * come with step 17.
 */
@Module({
  imports: [CqrsModule],
  providers: [
    OpenErasureHandler,
    RecordErasureReportHandler,
    ErasureUserDeletedConsumer,
    UserErasedConsumer,
    { provide: ERASURE_REPOSITORY, useClass: ErasurePrismaRepository },
  ],
})
export class ErasureLedgerModule {}
