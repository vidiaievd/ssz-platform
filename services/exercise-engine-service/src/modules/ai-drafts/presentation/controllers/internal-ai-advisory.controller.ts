import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  ServiceUnavailableException,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../../../common/guards/internal-auth.guard.js';
import { Result } from '../../../../shared/kernel/result.js';
import { advisoryView } from '../../../attempts/domain/ai-advisory.js';
import type { AiAdvisory } from '../../../attempts/domain/ai-advisory.js';
import { PutAiAdvisoryCommand } from '../../application/commands/put-ai-advisory/put-ai-advisory.command.js';
import type { PutAiAdvisoryError } from '../../application/commands/put-ai-advisory/put-ai-advisory.handler.js';
import { PutAiAdvisoryDto, toAdvisoryMeta, toAdvisoryWrite } from '../dto/put-ai-advisory.dto.js';

const REFUSALS: Record<Exclude<PutAiAdvisoryError['code'], 'ATTEMPT_NOT_FOUND' | 'CONTENT_UNAVAILABLE'>, string> = {
  NO_ADVISORY_REQUESTED: 'No advisory review was asked for this submission',
  ADVISORY_EXISTS: 'The advisory review of this submission is already written',
  TEMPLATE_NOT_SUPPORTED: 'The review is not of this template’s kind: `speech` is for a live answer, and only for one',
  VERDICT_INCOMPLETE: 'The verdict leaves items or criteria unruled',
  EXERCISE_GONE: 'The exercise was deleted',
};

/**
 * Where ai-service leaves a model's advisory review of work nobody reviews (plan 91, 1.8-91):
 * the review with a suggested rating the learner confirms or changes, or why there is none.
 * Service-to-service only: `x-internal-token`, not routed by the gateway; callers include the
 * `/api/v1` prefix.
 *
 * 200 with the record as the learner will read it; 404 / 422 `{ code }` — refused, not worth a
 * retry (`ADVISORY_EXISTS` on a settled record); 503 — content-service unreachable, retry.
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/attempts/:attemptId/ai-advisory')
export class InternalAiAdvisoryController {
  constructor(private readonly commandBus: CommandBus) {}

  @Put()
  @HttpCode(HttpStatus.OK)
  async put(@Param('attemptId', ParseUUIDPipe) attemptId: string, @Body() dto: PutAiAdvisoryDto) {
    const result: Result<AiAdvisory, PutAiAdvisoryError> = await this.commandBus.execute(
      new PutAiAdvisoryCommand(attemptId, toAdvisoryWrite(dto), toAdvisoryMeta(dto)),
    );
    if (result.isFail) {
      const error = result.error;
      switch (error.code) {
        case 'ATTEMPT_NOT_FOUND':
          throw new NotFoundException({ code: error.code, message: `Attempt ${attemptId} not found` });
        case 'CONTENT_UNAVAILABLE':
          throw new ServiceUnavailableException('The exercise could not be read from content-service');
        case 'VERDICT_INCOMPLETE':
          throw new UnprocessableEntityException({ code: error.code, message: REFUSALS[error.code], missing: error.missing });
        default:
          throw new UnprocessableEntityException({ code: error.code, message: REFUSALS[error.code] });
      }
    }
    return { attemptId, advisory: advisoryView(result.value) };
  }
}
