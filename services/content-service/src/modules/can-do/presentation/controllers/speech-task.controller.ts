import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import type { SpeechTaskMap } from '../../application/queries/get-speech-tasks/get-speech-tasks.handler.js';
import { GetSpeechTasksQuery } from '../../application/queries/get-speech-tasks/get-speech-tasks.query.js';
import { SpeechTaskMapResponseDto } from '../dto/speech-task.response.dto.js';

const LANGUAGE = /^[a-z]{2,3}$/i;

// The platform's speech task map (plan 103). It belongs to no school.
@ApiTags('Speech tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('speech-tasks')
export class SpeechTaskController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: 'The speech tasks by level, with sample phrases of a language',
    description: 'A language without phrases answers the same tasks with empty `phrases`.',
  })
  @ApiQuery({ name: 'language', required: true, example: 'nb' })
  @ApiQuery({ name: 'locale', required: false, example: 'uk' })
  @ApiOkResponse({ type: SpeechTaskMapResponseDto })
  @ApiBadRequestResponse({ description: '`INVALID_LANGUAGE` — missing or not a language code.' })
  @ApiUnauthorizedResponse({ description: 'No valid access token.' })
  async find(
    @Query('language') language?: string,
    @Query('locale') locale?: string,
  ): Promise<SpeechTaskMapResponseDto> {
    if (typeof language !== 'string' || !LANGUAGE.test(language)) {
      throw new BadRequestException({
        code: 'INVALID_LANGUAGE',
        message: '`language` is a two or three letter language code',
      });
    }
    return this.queryBus.execute<GetSpeechTasksQuery, SpeechTaskMap>(
      new GetSpeechTasksQuery(language, typeof locale === 'string' ? locale : 'en'),
    );
  }
}
