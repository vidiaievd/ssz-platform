import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../internal/internal-auth.guard.js';
import type { LearnerProfile } from '../application/learner-profile.js';
import { GetLearnerProfileQuery } from '../application/queries/get-learner-profile.query.js';

const LANGUAGE = /^[a-z]{2,3}$/;

/**
 * What a learner knows in a language, for the services that act on it (plan 105, У1). The
 * learner's own route comes with the level screen (У2).
 *
 * Callers send `x-service-token` (not `x-internal-token`) and the `/api/v1` prefix. A learner the
 * platform knows nothing about is answered too: every rule `no_data`, no level.
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/learners')
export class InternalLearnerProfileController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get(':userId/profile')
  async get(
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Query('language') language?: string,
  ): Promise<LearnerProfile> {
    if (!language || !LANGUAGE.test(language)) {
      throw new BadRequestException('language must be a language code such as nb');
    }
    return this.queryBus.execute<GetLearnerProfileQuery, LearnerProfile>(
      new GetLearnerProfileQuery(userId, language),
    );
  }
}
