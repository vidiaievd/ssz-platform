import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import type { LinkedWordReference } from '../../../../shared/application/word-reference-link.js';
import type { Result } from '../../../../shared/kernel/result.js';
import { TrainerReferenceResponseDto } from '../../../pronunciation-trainer/presentation/dto/trainer.dto.js';
import { CheckWordCommand } from '../../application/commands/check-word/check-word.command.js';
import type { CheckWordError, CheckWordResult } from '../../application/commands/check-word/check-word.handler.js';
import type {
  WordCheckAccess,
  WordCheckAccessError,
} from '../../application/queries/get-word-check-access/get-word-check-access.handler.js';
import { GetWordCheckAccessQuery } from '../../application/queries/get-word-check-access/get-word-check-access.query.js';
import type { GetWordReferenceError } from '../../application/queries/get-word-reference/get-word-reference.handler.js';
import { GetWordReferenceQuery } from '../../application/queries/get-word-reference/get-word-reference.query.js';
import {
  WordCheckAccessResponseDto,
  WordCheckRequestDto,
  WordCheckResponseDto,
  WordReferenceQueryDto,
} from '../dto/word-check.dto.js';

/** A dictionary word said on its card, outside any exercise (plan 106, К3). */
@ApiTags('word-checks')
@ApiBearerAuth()
@Controller('word-checks')
export class WordChecksController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Hear a learner say a dictionary word',
    description:
      'The text is the server’s: the entry with its gaps, brackets and variants off, or one word of it. Scored word by ' +
      'word and sound by sound, as a reading’s drill is. Paid by the learner’s school when it lets its learners check ' +
      'with a model (within its monthly credits per learner), else by the learner’s own plan. Nothing moves: no card, no ' +
      'progress, no event, no score kept; the take is deleted whatever came of it, unless it is still being converted. ' +
      'Every outcome of the model is a 200 — see `status`.',
  })
  @ApiResponse({ status: 200, type: WordCheckResponseDto })
  @ApiResponse({ status: 404, description: '`WORD_NOT_FOUND` — unknown, or not this learner’s to read' })
  @ApiResponse({
    status: 422,
    description: '`RECORDING_NOT_FOUND` / `RECORDING_FAILED`, `WORD_NOT_IN_ENTRY`, `NOTHING_TO_SAY` (the entry has no words to say)',
  })
  @ApiResponse({
    status: 503,
    description: '`PAYER_UNKNOWN` (nobody was charged), `CONTENT_UNAVAILABLE`, `MEDIA_UNAVAILABLE` — ask again',
  })
  async check(@Body() dto: WordCheckRequestDto, @CurrentUser() user: AuthenticatedUser): Promise<CheckWordResult> {
    const result = await this.commandBus.execute<CheckWordCommand, Result<CheckWordResult, CheckWordError>>(
      new CheckWordCommand(
        user.userId,
        dto.vocabularyItemId,
        dto.word ?? null,
        dto.recordingAssetId,
        dto.explain ?? false,
        dto.explanationLanguage ?? null,
      ),
    );
    if (result.isOk) return result.value;
    throw refusal(result.error.code);
  }

  @Get('access')
  @ApiOperation({
    summary: 'Whether to offer the learner a microphone on a card',
    description:
      'Who would pay, whether they may, and whether credits are left — nothing is called or counted, and a take is ' +
      'checked again. `periodEnd` — hide until then; null with `available: false` — not a matter of time.',
  })
  @ApiResponse({ status: 200, type: WordCheckAccessResponseDto })
  @ApiResponse({ status: 503, description: '`PAYER_UNKNOWN` / `ACCESS_UNKNOWN` — not known now, ask again later' })
  async access(@CurrentUser() user: AuthenticatedUser): Promise<WordCheckAccess> {
    const result = await this.queryBus.execute<GetWordCheckAccessQuery, Result<WordCheckAccess, WordCheckAccessError>>(
      new GetWordCheckAccessQuery(user.userId),
    );
    if (result.isOk) return result.value;
    throw refusal(result.error.code);
  }

  @Get('items/:vocabularyItemId/reference')
  @ApiOperation({
    summary: 'The reference of a dictionary word, for the trainer opened from its card',
    description:
      'The reading trainer’s reference (plan 95): the word alone, made once for everyone and paid by the platform. `ok` — ' +
      'a signed link to the WAV with its length, waveform and sounds on its time axis; `none` — no reference, and why ' +
      '(an expression asked for whole is `not_a_word`: name one of its words).',
  })
  @ApiResponse({ status: 200, type: TrainerReferenceResponseDto })
  @ApiResponse({ status: 404, description: '`WORD_NOT_FOUND`' })
  @ApiResponse({ status: 422, description: '`WORD_NOT_IN_ENTRY`, `NOTHING_TO_SAY`' })
  @ApiResponse({ status: 503, description: '`REFERENCE_UNAVAILABLE`, `CONTENT_UNAVAILABLE` — ask again' })
  async reference(
    @Param('vocabularyItemId', ParseUUIDPipe) vocabularyItemId: string,
    @Query() query: WordReferenceQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LinkedWordReference> {
    const result = await this.queryBus.execute<GetWordReferenceQuery, Result<LinkedWordReference, GetWordReferenceError>>(
      new GetWordReferenceQuery(user.userId, vocabularyItemId, query.word ?? null),
    );
    if (result.isOk) return result.value;
    throw refusal(result.error.code);
  }
}

function refusal(code: (CheckWordError | WordCheckAccessError | GetWordReferenceError)['code']): Error {
  switch (code) {
    case 'WORD_NOT_FOUND':
      return new NotFoundException({ code, message: 'No such word' });
    case 'WORD_NOT_IN_ENTRY':
      return new UnprocessableEntityException({ code, message: 'The word is not one of this entry' });
    case 'NOTHING_TO_SAY':
      return new UnprocessableEntityException({ code, message: 'This entry has nothing to say aloud' });
    case 'RECORDING_NOT_FOUND':
      return new UnprocessableEntityException({ code, message: 'No recording of this word by that id' });
    case 'RECORDING_FAILED':
      return new UnprocessableEntityException({ code, message: 'The recording was refused when it was uploaded — record it again' });
    case 'MEDIA_UNAVAILABLE':
      return new ServiceUnavailableException({ code, message: 'media-service is unavailable' });
    case 'CONTENT_UNAVAILABLE':
      return new ServiceUnavailableException({ code, message: 'The word could not be read right now' });
    case 'PAYER_UNKNOWN':
    case 'ACCESS_UNKNOWN':
      return new ServiceUnavailableException({ code, message: 'Whether the word can be checked is not known right now' });
    case 'REFERENCE_UNAVAILABLE':
      return new ServiceUnavailableException({ code, message: 'The reference could not be made now' });
  }
}
