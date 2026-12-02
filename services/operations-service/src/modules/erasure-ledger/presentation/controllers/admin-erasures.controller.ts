import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdminLevel } from '@ssz/contracts';
import { RequireAdminLevel } from '../../../../common/decorators/require-admin-level.decorator.js';
import { AdminLevelGuard } from '../../../../common/guards/admin-level.guard.js';
import type { ErasurePage } from '../../application/queries/erasure-queries.handler.js';
import type { ErasureDetailView } from '../../application/queries/erasure.view.js';
import { GetErasureQuery, ListErasuresQuery } from '../../application/queries/list-erasures.query.js';
import { ErasureDetailDto, ErasurePageDto, ErasuresQueryDto } from '../dto/admin-erasures.dto.js';

/**
 * «Service» page of the admin panel, tab «Erasure» (plan 96, step 17): which services confirmed a deleted
 * account. Read only — a silent service is chased in that service, nothing here erases or retries.
 */
@ApiTags('Admin · operations')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'No or invalid token' })
@ApiResponse({ status: 403, description: 'Not a platform admin, or ADMIN_LEVEL_REQUIRED' })
@UseGuards(AdminLevelGuard)
@RequireAdminLevel(AdminLevel.SUPPORT)
@Controller('admin/operations/erasures')
export class AdminErasuresController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: 'Deleted accounts and who confirmed their erasure',
    description:
      '`complete` — all twelve services reported; `overdue` — someone is still silent OPS_ERASURE_OVERDUE_HOURS (24) ' +
      'after the deletion; `pending` before that.',
  })
  @ApiResponse({ status: 200, type: ErasurePageDto })
  list(@Query() query: ErasuresQueryDto): Promise<ErasurePage> {
    return this.queryBus.execute(new ListErasuresQuery(query.status ?? null, query.page ?? 1, query.limit ?? 25));
  }

  @Get(':userId')
  @ApiOperation({ summary: "One deleted account's erasure, service by service" })
  @ApiResponse({ status: 200, type: ErasureDetailDto })
  @ApiResponse({ status: 404, description: 'ERASURE_NOT_FOUND — the ledger never heard of this user' })
  async get(@Param('userId', ParseUUIDPipe) userId: string): Promise<ErasureDetailView> {
    const view: ErasureDetailView | null = await this.queryBus.execute(new GetErasureQuery(userId));
    if (!view) throw new NotFoundException({ code: 'ERASURE_NOT_FOUND', message: 'ERASURE_NOT_FOUND' });
    return view;
  }
}
