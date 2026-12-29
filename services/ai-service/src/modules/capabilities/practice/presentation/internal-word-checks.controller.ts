import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiHeader, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../../../common/guards/internal-auth.guard.js';
import type { WordCheckAccessOutcome } from '../application/word-check-access/word-check-access.handler.js';
import { WordCheckAccessQuery } from '../application/word-check-access/word-check-access.query.js';
import { WordCheckAccessRequestDto, WordCheckAccessResponseDto } from './word-check-access.dto.js';

/** Whether a dictionary word's take would be heard now (plan 106, К3). Not routed by the gateway. */
@ApiTags('Internal — word checks')
@ApiHeader({ name: 'x-internal-token', required: true })
@ApiUnauthorizedResponse({ description: 'Missing or invalid x-internal-token' })
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/word-checks')
export class InternalWordChecksController {
  constructor(private readonly queryBus: QueryBus) {}

  @Post('access')
  @HttpCode(200)
  @ApiOperation({
    summary: "May a learner's take of a dictionary word be heard now",
    description:
      "The payer's `ai.practice` through the gate (policy, tariff, credits), then the learner's month at the school. " +
      'Nothing is called, counted or written; the take itself goes to `sentence-checks` with `wordCheck` and is checked ' +
      'again. Every outcome is a 200: `available`, `refused` (`not_available` / `pool_empty` / `learner_limit`) or ' +
      '`failed` (`gate_unavailable`).',
  })
  @ApiOkResponse({ type: WordCheckAccessResponseDto })
  async access(@Body() body: WordCheckAccessRequestDto): Promise<WordCheckAccessResponseDto> {
    return this.queryBus.execute<WordCheckAccessQuery, WordCheckAccessOutcome>(
      new WordCheckAccessQuery(body.userId, body.schoolId, body.perLearnerMonthlyCredits),
    );
  }
}
