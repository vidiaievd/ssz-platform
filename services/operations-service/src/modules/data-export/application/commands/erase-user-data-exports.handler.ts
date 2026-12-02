import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import { EraseUserDataExportsCommand } from './erase-user-data-exports.command.js';

/**
 * Deletes the user's requests. The archives themselves are media's: its own `auth.user.deleted` handler
 * deletes every file of the user. A collector still running finds its row gone at the end, does not mark
 * it ready (no letter) and discards the archive it had just stored.
 */
@CommandHandler(EraseUserDataExportsCommand)
export class EraseUserDataExportsHandler implements ICommandHandler<EraseUserDataExportsCommand, number> {
  private readonly logger = new Logger(EraseUserDataExportsHandler.name);

  constructor(@Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository) {}

  async execute(command: EraseUserDataExportsCommand): Promise<number> {
    const removed = await this.exports.deleteByUser(command.userId);
    if (removed > 0) this.logger.log(`erased ${removed} data export request(s) of ${command.userId}`);
    return removed;
  }
}
