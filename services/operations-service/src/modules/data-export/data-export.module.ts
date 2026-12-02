import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import type { AppConfig } from '../../config/configuration.js';
import { EraseUserDataExportsHandler } from './application/commands/erase-user-data-exports.handler.js';
import { RequestDataExportHandler } from './application/commands/request-data-export.handler.js';
import { RequestSupportExportHandler } from './application/commands/request-support-export.handler.js';
import { ListUserExportsHandler } from './application/queries/list-user-exports.handler.js';
import { AdminDataExportsController } from './presentation/controllers/admin-data-exports.controller.js';
import { ARCHIVE_STORE } from './application/ports/archive-store.port.js';
import { USER_DATA_SOURCE } from './application/ports/user-data-source.port.js';
import { GetMyDataExportHandler } from './application/queries/get-my-data-export.handler.js';
import { SignDataExportLinkHandler } from './application/queries/sign-data-export-link.handler.js';
import {
  DATA_EXPORT_SETTINGS,
  DataExportCollector,
  type DataExportSettings,
} from './application/services/data-export-collector.js';
import { DataExportMaintenance } from './application/services/data-export-maintenance.js';
import { DATA_EXPORT_REPOSITORY } from './domain/data-export.repository.js';
import { MediaArchiveStoreHttp } from './infrastructure/http/media-archive-store.http.js';
import { UserDataSourceHttp } from './infrastructure/http/user-data-source.http.js';
import { DataExportWorker } from './infrastructure/jobs/data-export.worker.js';
import { DataExportPrismaRepository } from './infrastructure/persistence/data-export.prisma.repository.js';
import { DataExportController } from './presentation/controllers/data-export.controller.js';
import { JobRunsModule } from '../job-runs/job-runs.module.js';
import { UserDeletedConsumer } from './presentation/events/user-deleted.consumer.js';

/** The learner's data export (plan 96, step 15): requests, the collector, the archive's links. */
@Module({
  imports: [CqrsModule, JobRunsModule],
  controllers: [DataExportController, AdminDataExportsController],
  providers: [
    RequestDataExportHandler,
    RequestSupportExportHandler,
    ListUserExportsHandler,
    EraseUserDataExportsHandler,
    GetMyDataExportHandler,
    SignDataExportLinkHandler,
    DataExportCollector,
    DataExportMaintenance,
    DataExportWorker,
    UserDeletedConsumer,
    { provide: DATA_EXPORT_REPOSITORY, useClass: DataExportPrismaRepository },
    { provide: USER_DATA_SOURCE, useClass: UserDataSourceHttp },
    { provide: ARCHIVE_STORE, useClass: MediaArchiveStoreHttp },
    {
      provide: DATA_EXPORT_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>): DataExportSettings => ({
        linkBaseUrl: config.get<AppConfig['dataExport']>('dataExport')!.linkBaseUrl,
      }),
    },
  ],
})
export class DataExportModule {}
