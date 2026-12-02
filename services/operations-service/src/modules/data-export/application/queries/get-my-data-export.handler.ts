import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { nextAllowedAt } from '../../domain/data-export.js';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import { toDataExportView } from '../dto/data-export.view.js';
import { GetMyDataExportQuery, type MyDataExport } from './get-my-data-export.query.js';

@QueryHandler(GetMyDataExportQuery)
export class GetMyDataExportHandler implements IQueryHandler<GetMyDataExportQuery, MyDataExport> {
  constructor(@Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository) {}

  async execute(query: GetMyDataExportQuery): Promise<MyDataExport> {
    const [latest, counting] = await Promise.all([
      this.exports.findLatest(query.userId),
      this.exports.findLatestCounting(query.userId),
    ]);
    return {
      latest: latest ? toDataExportView(latest) : null,
      nextAllowedAt: nextAllowedAt(counting, new Date())?.toISOString() ?? null,
    };
  }
}
