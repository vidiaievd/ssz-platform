import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  DATA_EXPORT_ROW_RETENTION_DAYS,
  STALE_COLLECTING_MS,
} from '../../domain/data-export.js';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';

export interface DataExportMaintenanceReport {
  expired: number;
  interrupted: number;
  deleted: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The request rows' own upkeep (OPS_JOBS `operations.data_export_cleanup`; its report joins in step 17):
 * ready archives past their end become `expired` (media deletes the file by its own pass), a collection cut
 * off by a restart is failed so the learner may ask again, and rows past 90 days are deleted.
 */
@Injectable()
export class DataExportMaintenance {
  private readonly logger = new Logger(DataExportMaintenance.name);

  constructor(@Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository) {}

  async run(now: Date = new Date()): Promise<DataExportMaintenanceReport> {
    const expired = await this.exports.expireReady(now);
    const interrupted = await this.exports.failStale(new Date(now.getTime() - STALE_COLLECTING_MS), now);
    const deleted = await this.exports.deleteRequestedBefore(
      new Date(now.getTime() - DATA_EXPORT_ROW_RETENTION_DAYS * DAY_MS),
    );
    if (expired + interrupted + deleted > 0) {
      this.logger.log(`data exports: ${expired} expired, ${interrupted} interrupted, ${deleted} deleted`);
    }
    return { expired, interrupted, deleted };
  }
}
