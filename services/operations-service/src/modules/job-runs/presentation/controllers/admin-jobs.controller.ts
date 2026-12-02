import { BadRequestException, Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdminLevel } from '@ssz/contracts';
import { RequireAdminLevel } from '../../../../common/decorators/require-admin-level.decorator.js';
import { AdminLevelGuard } from '../../../../common/guards/admin-level.guard.js';
import { ListJobRunsQuery, type ListJobRunsResult } from '../../application/queries/list-job-runs.query.js';
import type { JobsOverview } from '../../application/queries/list-jobs.handler.js';
import { ListJobsQuery } from '../../application/queries/list-jobs.query.js';
import { JobRunsPageDto, JobRunsQueryDto, JobsOverviewDto } from '../dto/admin-jobs.dto.js';

/**
 * «Service» page of the admin panel, tab «Jobs» (plan 96, step 17): what the platform's timers did.
 * Read only — a job is run and configured in its own service. Gateway: `location /api/v1/admin/operations`.
 */
@ApiTags('Admin · operations')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'No or invalid token' })
@ApiResponse({ status: 403, description: 'Not a platform admin, or ADMIN_LEVEL_REQUIRED' })
@UseGuards(AdminLevelGuard)
@RequireAdminLevel(AdminLevel.SUPPORT)
@Controller('admin/operations/jobs')
export class AdminJobsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: 'Every job with its last run',
    description:
      'One row per job of OPS_JOBS: the last run, the last failure, failures in 7 days and `silent` — nothing came for ' +
      'three expected periods (or never). Silent jobs first, then those whose last run failed.',
  })
  @ApiResponse({ status: 200, type: JobsOverviewDto })
  list(): Promise<JobsOverview> {
    return this.queryBus.execute(new ListJobsQuery());
  }

  @Get(':service/:job/runs')
  @ApiOperation({ summary: "One job's runs, newest first", description: 'Kept 90 days; keyset paging by `nextCursor`.' })
  @ApiResponse({ status: 200, type: JobRunsPageDto })
  @ApiResponse({ status: 400, description: 'INVALID_CURSOR' })
  @ApiResponse({ status: 404, description: 'UNKNOWN_JOB' })
  async runs(
    @Param('service') service: string,
    @Param('job') job: string,
    @Query() query: JobRunsQueryDto,
  ): Promise<JobRunsPageDto> {
    const result: ListJobRunsResult = await this.queryBus.execute(
      new ListJobRunsQuery(service, job, query.limit ?? 50, query.cursor ?? null),
    );
    if (result.isFail) {
      if (result.error === 'UNKNOWN_JOB') throw new NotFoundException({ code: 'UNKNOWN_JOB', message: 'UNKNOWN_JOB' });
      throw new BadRequestException({ code: 'INVALID_CURSOR', message: 'INVALID_CURSOR' });
    }
    return result.value;
  }
}
