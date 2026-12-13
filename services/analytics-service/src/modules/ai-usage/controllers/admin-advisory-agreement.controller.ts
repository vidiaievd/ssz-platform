import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminLevel } from '@ssz/contracts';
import { parseOptionalDayRange } from '../../../common/day-range.js';
import { RequireAdminLevel } from '../../../common/decorators/require-admin-level.decorator.js';
import { AdminLevelGuard } from '../../../common/guards/admin-level.guard.js';
import { AdvisoryAgreementDto } from '../dto/advisory-agreement.dto.js';
import { GetAdvisoryAgreementQuery } from '../queries/get-advisory-agreement.query.js';

/**
 * Advisory review of self-study work (plan 91, 1.8-91, step 5): how often learners take the
 * model's suggested rating, and how much work is never rated. The path sits under `admin/ai`,
 * which the gateway sends to ai-service — this exact path comes here instead
 * (`location = /api/v1/admin/ai/advisory-agreement`).
 */
@ApiTags('Admin AI advisory review')
@ApiBearerAuth()
@UseGuards(AdminLevelGuard)
@RequireAdminLevel(AdminLevel.SUPPORT)
@Controller('admin/ai/advisory-agreement')
export class AdminAdvisoryAgreementController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: "Learners' agreement with advisory reviews, and the share of work left unconfirmed",
    description:
      'Per exercise template: reviews asked for, ratings given (beside a suggestion or before one), work never ' +
      'rated (memory stays silent on it), and per model the suggested × chosen table. Days are hand-in days, so ' +
      'the newest read as more unconfirmed than they will end up. Not part of the review gate. Admin-panel ' +
      'token, level `support` or higher.',
  })
  @ApiQuery({ name: 'from', required: false, description: 'First UTC hand-in day, inclusive (YYYY-MM-DD); omitted = all time' })
  @ApiQuery({ name: 'to', required: false, description: 'Last UTC hand-in day, inclusive (YYYY-MM-DD); omitted = all time' })
  @ApiOkResponse({ type: AdvisoryAgreementDto })
  @ApiBadRequestResponse({ description: 'Not a calendar day, or `from` after `to`' })
  @ApiUnauthorizedResponse({ description: 'No or invalid token' })
  @ApiForbiddenResponse({ description: 'Not platform_admin, or a token without an admin level (`ADMIN_LEVEL_REQUIRED`)' })
  async agreement(@Query('from') from?: string, @Query('to') to?: string): Promise<AdvisoryAgreementDto> {
    const range = parseOptionalDayRange(from, to);
    return this.queryBus.execute(new GetAdvisoryAgreementQuery(range.from, range.to));
  }
}
