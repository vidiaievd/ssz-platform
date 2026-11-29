import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import { ContentClientError } from '../../../../shared/application/ports/content-client.port.js';
import type { Result } from '../../../../shared/kernel/result.js';
import { GetTrainerWordsQuery } from '../../application/queries/get-trainer-words/get-trainer-words.query.js';
import type {
  GetTrainerWordsError,
  TrainerWordsResult,
} from '../../application/queries/get-trainer-words/get-trainer-words.handler.js';
import { GetTrainerReferenceQuery } from '../../application/queries/get-trainer-reference/get-trainer-reference.query.js';
import type {
  GetTrainerReferenceError,
  TrainerReference,
} from '../../application/queries/get-trainer-reference/get-trainer-reference.handler.js';
import {
  TrainerReferenceQueryDto,
  TrainerReferenceResponseDto,
  TrainerWordsResponseDto,
} from '../dto/trainer.dto.js';

/**
 * The pronunciation trainer of a reading (plan 95, step 4): its words and the reference of each.
 * A try is the existing `sentence-checks` with the word as the sentence.
 */
@ApiTags('pronunciation-trainer')
@ApiBearerAuth()
@Controller('exercises/:exerciseId/attempts/:attemptId/trainer')
export class PronunciationTrainerController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: 'The words the pronunciation trainer offers (plan 95, Q1–Q2)',
    description:
      'read_aloud only, the learner\'s own attempt (any status). Every distinct word of each passage, function words ' +
      'left out unless weak; weak first — what the last machine review of this exercise found unclear or remarked — ' +
      'then the rest in order. «Сказать» tries are not kept by the server: the screen adds its own.',
  })
  @ApiResponse({ status: 200, type: TrainerWordsResponseDto })
  @ApiResponse({ status: 403, description: 'Not your attempt' })
  @ApiResponse({ status: 404, description: 'Attempt not found' })
  @ApiResponse({ status: 422, description: 'Not a reading, or its exercise could not be read' })
  @ApiResponse({ status: 503, description: 'The passage words could not be read (ai-service)' })
  async words(
    @Param('exerciseId') _exerciseId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<TrainerWordsResult> {
    const result: Result<TrainerWordsResult, GetTrainerWordsError> = await this.queryBus.execute(
      new GetTrainerWordsQuery(attemptId, user.userId),
    );
    if (result.isOk) return result.value;
    const err = result.error;
    if (err instanceof ContentClientError) throw new UnprocessableEntityException(err.message);
    switch (err.code) {
      case 'PASSAGE_WORDS_UNAVAILABLE':
        throw new ServiceUnavailableException({ code: err.code, message: 'The passage words could not be read' });
      default:
        throw accessException(err.code);
    }
  }

  @Get('words/:word/reference')
  @ApiOperation({
    summary: "A passage word's reference: Azure Finn, the word alone, made once for everyone (plan 95, Q4–Q7)",
    description:
      'Only a word of the attempt\'s own passage. `ok` — a signed link to the WAV (silence trimmed) with its length, ' +
      'waveform and sounds on its time axis; `none` — no reference, and why (a toneme the voice got wrong, a word ' +
      'not in the lexicon, a homograph): the screen keeps the learner\'s own wave. The platform pays the synthesis.',
  })
  @ApiResponse({ status: 200, type: TrainerReferenceResponseDto })
  @ApiResponse({ status: 403, description: 'Not your attempt' })
  @ApiResponse({ status: 404, description: 'Attempt not found' })
  @ApiResponse({ status: 422, description: 'Not a reading; `WORD_NOT_IN_PASSAGE`' })
  @ApiResponse({ status: 503, description: '`REFERENCE_UNAVAILABLE` — synthesis or media did not answer; ask again' })
  async reference(
    @Param('exerciseId') _exerciseId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Param('word') word: string,
    @Query() dto: TrainerReferenceQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<TrainerReference> {
    const result: Result<TrainerReference, GetTrainerReferenceError> = await this.queryBus.execute(
      new GetTrainerReferenceQuery(attemptId, user.userId, dto.itemId, word),
    );
    if (result.isOk) return result.value;
    const err = result.error;
    if (err instanceof ContentClientError) throw new UnprocessableEntityException(err.message);
    switch (err.code) {
      case 'WORD_NOT_IN_PASSAGE':
        throw new UnprocessableEntityException({ code: err.code, message: 'The word is not one of this passage' });
      case 'REFERENCE_UNAVAILABLE':
        throw new ServiceUnavailableException({ code: err.code, message: 'The reference could not be made now' });
      default:
        throw accessException(err.code);
    }
  }
}

function accessException(code: 'ATTEMPT_NOT_FOUND' | 'FORBIDDEN' | 'UNSUPPORTED_TEMPLATE'): Error {
  if (code === 'ATTEMPT_NOT_FOUND') return new NotFoundException('Attempt not found');
  if (code === 'FORBIDDEN') return new ForbiddenException('Not your attempt');
  return new UnprocessableEntityException('Only a reading aloud has a pronunciation trainer');
}
