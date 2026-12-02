import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { adminAuditEntry } from '../../../../shared/application/admin-audit.js';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import { toDataExportAdminView, type DataExportAdminView } from '../dto/data-export.view.js';
import { RequestSupportExportCommand } from './request-support-export.command.js';

@CommandHandler(RequestSupportExportCommand)
export class RequestSupportExportHandler implements ICommandHandler<RequestSupportExportCommand, DataExportAdminView> {
  private readonly logger = new Logger(RequestSupportExportHandler.name);

  constructor(@Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository) {}

  async execute(command: RequestSupportExportCommand): Promise<DataExportAdminView> {
    const now = new Date();
    const created = await this.exports.requestBySupport(command.userId, (exportId) =>
      adminAuditEntry({
        actor: command.actor,
        action: 'data_export.requested',
        targetType: 'user',
        targetId: command.userId,
        reason: command.reason,
        after: { exportId },
        now,
      }),
    );
    this.logger.log(`support export ${created.id} of ${command.userId} by ${command.actor.userId}`);
    return toDataExportAdminView(created);
  }
}
