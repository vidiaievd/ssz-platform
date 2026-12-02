import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Result } from '../../../../shared/kernel/result.js';
import { nextAllowedAt } from '../../domain/data-export.js';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import { toDataExportView } from '../dto/data-export.view.js';
import {
  RequestDataExportCommand,
  type ExportRateLimited,
  type RequestDataExportResult,
} from './request-data-export.command.js';

/**
 * Opens a `pending` request; the collector picks it up within seconds. Refused while the last request that
 * counts (one being collected included) is younger than 30 days — GDPR art. 12(5), support makes extra ones.
 */
@CommandHandler(RequestDataExportCommand)
export class RequestDataExportHandler implements ICommandHandler<RequestDataExportCommand, RequestDataExportResult> {
  constructor(@Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository) {}

  async execute(command: RequestDataExportCommand): Promise<RequestDataExportResult> {
    const outcome = await this.exports.request(command.userId, 'user', (latest) => nextAllowedAt(latest, new Date()));
    if ('refused' in outcome) {
      return Result.fail<never, ExportRateLimited>({
        code: 'EXPORT_RATE_LIMITED',
        nextAllowedAt: outcome.refused.nextAllowedAt.toISOString(),
      });
    }
    return Result.ok(toDataExportView(outcome.created));
  }
}
