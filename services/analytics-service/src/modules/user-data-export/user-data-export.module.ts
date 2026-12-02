import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ExportUserDataHandler } from './application/queries/export-user-data.handler.js';
import { USER_DATA_EXPORT_READER } from './application/ports/user-data-export-reader.port.js';
import { UserDataExportPrismaReader } from './infrastructure/persistence/user-data-export.prisma.reader.js';
import { UserDataExportController } from './presentation/user-data-export.controller.js';

/**
 * The learner's data export (plan 96, step 13). No domain layer: a read across tables this
 * service keeps about the user, owning none of them.
 */
@Module({
  imports: [CqrsModule],
  controllers: [UserDataExportController],
  providers: [
    ExportUserDataHandler,
    { provide: USER_DATA_EXPORT_READER, useClass: UserDataExportPrismaReader },
  ],
})
export class UserDataExportModule {}
