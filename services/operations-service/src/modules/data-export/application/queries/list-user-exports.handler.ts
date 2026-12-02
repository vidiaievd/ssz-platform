import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import { toDataExportAdminView, type DataExportAdminView } from '../dto/data-export.view.js';
import { ListUserExportsQuery } from './list-user-exports.query.js';

/** Rows live 90 days, so a user has a handful at most; 50 caps a runaway. */
const LIMIT = 50;

@QueryHandler(ListUserExportsQuery)
export class ListUserExportsHandler implements IQueryHandler<ListUserExportsQuery, { items: DataExportAdminView[] }> {
  constructor(@Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository) {}

  async execute(query: ListUserExportsQuery): Promise<{ items: DataExportAdminView[] }> {
    const rows = await this.exports.listByUser(query.userId, LIMIT);
    return { items: rows.map(toDataExportAdminView) };
  }
}
