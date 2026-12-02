import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdminLevel } from '@ssz/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { RequireAdminLevel } from '../../../../common/decorators/require-admin-level.decorator.js';
import { AdminLevelGuard } from '../../../../common/guards/admin-level.guard.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import { RequestSupportExportCommand } from '../../application/commands/request-support-export.command.js';
import type { DataExportAdminView } from '../../application/dto/data-export.view.js';
import { ListUserExportsQuery } from '../../application/queries/list-user-exports.query.js';
import {
  DataExportAdminDto,
  DataExportAdminListDto,
  RequestSupportExportDto,
  UserExportsQueryDto,
} from '../dto/admin-data-export.dto.js';

/**
 * «Service» page of the admin panel, tab «Exports» (plan 96, step 17). Support sees a user's requests and,
 * at level `super`, makes an extra one; the archive itself only ever reaches the learner.
 */
@ApiTags('Admin · operations')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'No or invalid token' })
@ApiResponse({ status: 403, description: 'Not a platform admin, or ADMIN_LEVEL_REQUIRED' })
@UseGuards(AdminLevelGuard)
@RequireAdminLevel(AdminLevel.SUPPORT)
@Controller('admin/operations/exports')
export class AdminDataExportsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: "A user's archive requests, newest first", description: 'Rows live 90 days.' })
  @ApiResponse({ status: 200, type: DataExportAdminListDto })
  list(@Query() query: UserExportsQueryDto): Promise<{ items: DataExportAdminView[] }> {
    return this.queryBus.execute(new ListUserExportsQuery(query.userId));
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @RequireAdminLevel(AdminLevel.SUPER)
  @ApiOperation({
    summary: 'Make an extra archive for a user',
    description:
      'Past the 30-day limit and not counted for it. The learner gets the letter and downloads it on their «Security» ' +
      'screen; support never sees the archive. On the admin trail (`data_export.requested`) with its reason.',
  })
  @ApiResponse({ status: 202, type: DataExportAdminDto })
  @ApiResponse({ status: 400, description: 'REASON_REQUIRED' })
  async request(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() body: RequestSupportExportDto,
  ): Promise<DataExportAdminView> {
    const reason = body.reason.trim();
    if (!reason) throw new BadRequestException({ code: 'REASON_REQUIRED', message: 'REASON_REQUIRED' });
    return this.commandBus.execute(
      new RequestSupportExportCommand({ userId: admin.userId, level: admin.adminLevel! }, body.userId, reason),
    );
  }
}
