import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  userDataExportSection,
  type UserDataExportSection,
} from '@ssz/contracts';
import {
  USER_DATA_EXPORT_READER,
  type IUserDataExportReader,
} from '../ports/user-data-export-reader.port.js';
import { ExportUserDataQuery } from './export-user-data.query.js';

@QueryHandler(ExportUserDataQuery)
export class ExportUserDataHandler implements IQueryHandler<ExportUserDataQuery> {
  constructor(
    @Inject(USER_DATA_EXPORT_READER)
    private readonly reader: IUserDataExportReader,
  ) {}

  async execute(query: ExportUserDataQuery): Promise<UserDataExportSection> {
    return userDataExportSection(
      'user-profile',
      query.userId,
      await this.reader.read(query.userId),
    );
  }
}
