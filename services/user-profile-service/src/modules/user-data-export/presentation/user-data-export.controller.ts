import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiExcludeController } from '@nestjs/swagger';
import type { UserDataExportSection } from '@ssz/contracts';
import { Public } from '../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../../common/guards/internal-auth.guard.js';
import { ExportUserDataQuery } from '../application/queries/export-user-data.query.js';

/**
 * `USER_DATA_EXPORT_ROUTE` (plan 96, step 13): the profile part of a learner's data export, for
 * operations-service only (`x-service-token`). Not routed by the gateway.
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/users')
export class UserDataExportController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get(':userId/export')
  async export(
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ): Promise<UserDataExportSection> {
    return this.queryBus.execute(new ExportUserDataQuery(userId));
  }
}
