import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../infrastructure/auth/jwt-verifier.service.js';
import type { Result } from '../../../shared/kernel/result.js';
import { IntroduceCardCommand } from '../application/commands/introduce-card.command.js';
import { AddReachedAtomCommand } from '../application/commands/add-reached-atom.command.js';
import {
  BulkIntroduceFromVocabularyListCommand,
} from '../application/commands/bulk-introduce-from-vocabulary-list.command.js';
import type { BulkIntroduceResult } from '../application/commands/bulk-introduce-from-vocabulary-list.handler.js';
import { ReviewCardCommand } from '../application/commands/review-card.command.js';
import { SuspendCardCommand } from '../application/commands/suspend-card.command.js';
import { UnsuspendCardCommand } from '../application/commands/unsuspend-card.command.js';
import { GetDueCardsQuery } from '../application/queries/get-due-cards.query.js';
import { GetCardByIdQuery } from '../application/queries/get-card-by-id.query.js';
import { GetUserSrsStatsQuery } from '../application/queries/get-user-srs-stats.query.js';
import { GetCardStatesQuery } from '../application/queries/get-card-states.query.js';
import { GetVocabularyReplicaQuery } from '../application/queries/get-vocabulary-replica.query.js';
import type {
  ReviewCardDto,
  SrsStatsDto,
  DueCardsEnvelope,
  CardStatesEnvelope,
  VocabularyReplicaEnvelope,
} from '../application/dto/srs.dto.js';
import {
  SrsAtomCoverageUnavailableError,
  SrsCardNotFoundError,
  SrsCardUnauthorizedError,
  SrsCardSuspendedError,
  SrsReviewLimitError,
  type SrsApplicationError,
} from '../application/errors/srs-application.errors.js';
import {
  ReviewCardRequest,
  GetDueCardsRequest,
  IntroduceCardRequest,
  BulkIntroduceRequest,
  AddReachedAtomRequest,
} from './dto/review-card.request.js';
import {
  ReviewCardResponse,
  SrsStatsResponse,
  BulkIntroduceResponse,
  VocabularyReplicaResponse,
} from './dto/srs.response.js';
import {
  CARD_STATES_MAX_IDS,
  CardStatesResponse,
  GetCardStatesRequest,
} from './dto/card-states.dto.js';
import { ApplyPlacementCommand } from '../application/commands/apply-placement/apply-placement.command.js';
import type { ApplyPlacementResult } from '../application/commands/apply-placement/apply-placement.handler.js';
import { ParseGrammarAtomIdPipe } from './pipes/parse-grammar-atom-id.pipe.js';

@ApiTags('srs')
@ApiBearerAuth()
@Controller('srs')
export class SrsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  // ─── Due queue ────────────────────────────────────────────────────────────────

  @Get('due')
  @ApiOperation({
    summary: 'List cards due for review with daily-limit and streak metadata',
    description:
      'Returns up to `limit` cards due at or before now, ordered by dueAt ascending, plus ' +
      '`reviewedToday`, `dailyLimit`, and `streakDays` for the UI progress ring. ' +
      'Backed by a Redis sorted-set cache; falls back to DB on cache miss. ' +
      'VOCABULARY_WORD cards come with their word content resolved (`front`/`back`); ' +
      'EXERCISE cards do not — the exercise runner fetches those separately. ' +
      '`track` narrows the queue to one memory and narrows the budget numbers with it.',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'language', required: false, type: String, example: 'ru' })
  @ApiQuery({ name: 'includeExamples', required: false, type: Boolean, example: true })
  @ApiQuery({ name: 'track', required: false, enum: ['lexis', 'grammar'], example: 'lexis' })
  @ApiResponse({ status: 200 })
  async getDueCards(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: GetDueCardsRequest,
  ): Promise<DueCardsEnvelope> {
    return this.queryBus.execute(
      new GetDueCardsQuery(
        user.userId,
        query.limit ?? 20,
        query.language ?? 'en',
        query.includeExamples ?? false,
        query.track,
      ),
    );
  }

  // ─── Stats ────────────────────────────────────────────────────────────────────

  @Get('stats/me')
  @ApiOperation({ summary: "Get current user's SRS statistics" })
  @ApiResponse({ status: 200, type: SrsStatsResponse })
  async getMyStats(@CurrentUser() user: AuthenticatedUser): Promise<SrsStatsResponse> {
    return this.queryBus.execute(new GetUserSrsStatsQuery(user.userId));
  }

  // ─── Bulk card states ─────────────────────────────────────────────────────────

  @Post('cards/states')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Get SRS card states for a list of content ids',
    description:
      'Returns the current user’s card state, stability and due date for each requested ' +
      'content id. POST rather than GET because the id list can cover a whole unit’s ' +
      'glossary. Content ids the user has no card for are omitted from the response — ' +
      'treat them as NEW. Reads only; introducing a card is a separate call.',
  })
  @ApiResponse({ status: 200, type: CardStatesResponse })
  @ApiResponse({
    status: 400,
    description: `More than ${CARD_STATES_MAX_IDS} content ids, or a non-UUID id`,
  })
  async getCardStates(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: GetCardStatesRequest,
  ): Promise<CardStatesEnvelope> {
    return this.queryBus.execute(
      new GetCardStatesQuery(user.userId, body.contentType, body.contentIds),
    );
  }

  // ─── Vocabulary replica ───────────────────────────────────────────────────────

  // Declared before `cards/:id`, which would otherwise take `vocabulary` for a card id.
  @Get('cards/vocabulary')
  @ApiOperation({
    summary: "All of the current user's vocabulary cards, for reviewing offline",
    description:
      'Every VOCABULARY_WORD card with its full FSRS state, suspended included, plus ' +
      "today's vocabulary review count and cap. A client keeps this copy to go on reviewing " +
      'words without a connection; its reviews come back through `POST cards/:id/review` ' +
      'with their original `reviewedAt`, and the next copy replaces whatever it computed. ' +
      'No word content and no predicted intervals.',
  })
  @ApiResponse({ status: 200, type: VocabularyReplicaResponse })
  async getVocabularyReplica(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VocabularyReplicaEnvelope> {
    return this.queryBus.execute(new GetVocabularyReplicaQuery(user.userId));
  }

  // Declared before `cards/:id`, which would otherwise take `replica` for a card id.
  @Get('cards/replica')
  @ApiOperation({
    summary: "All of the current user's visible cards, for counting and reviewing offline",
    description:
      'Every VOCABULARY_WORD, EXERCISE and EXERCISE_GAP card with its full FSRS state, ' +
      'suspended included and ordered by dueAt, plus today\'s review count and cap (all three ' +
      'types are on the lexical track). Due and not suspended, these are exactly what ' +
      '`stats.dueNowCount` counts. Shadow cards (grammar and sound atoms) are never in it. ' +
      'No word content and no predicted intervals.',
  })
  @ApiResponse({ status: 200, type: VocabularyReplicaResponse })
  async getCardReplica(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VocabularyReplicaEnvelope> {
    return this.queryBus.execute(new GetVocabularyReplicaQuery(user.userId, 'all'));
  }

  // ─── Card actions ─────────────────────────────────────────────────────────────

  @Get('cards/:id')
  @ApiOperation({ summary: 'Get a single SRS review card by ID' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, type: ReviewCardResponse })
  @ApiResponse({ status: 404, description: 'Card not found' })
  async getCard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ReviewCardResponse> {
    const result: Result<ReviewCardDto, SrsApplicationError> = await this.queryBus.execute(
      new GetCardByIdQuery(user.userId, id),
    );
    return this.unwrap(result);
  }

  @Post('cards/:id/review')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Submit a review rating for a card',
    description:
      'Applies the FSRS algorithm, updates the card state, and returns the rescheduled card. ' +
      'Counts against the daily review cap (SRS_DAILY_REVIEWS_LIMIT); past the cap, ' +
      'resubmit with `carryOnPastLimit` once the learner has chosen to keep going. ' +
      'Pass `idempotencyKey` to make a replayed submission return the card unchanged.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, type: ReviewCardResponse })
  @ApiResponse({ status: 404, description: 'Card not found' })
  @ApiResponse({ status: 403, description: 'Card belongs to another user' })
  @ApiResponse({ status: 422, description: 'Card is suspended' })
  @ApiResponse({
    status: 429,
    description: 'Daily review limit reached — offer to carry on, then retry with the flag',
  })
  async reviewCard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: ReviewCardRequest,
  ): Promise<ReviewCardResponse> {
    const result: Result<ReviewCardDto, SrsApplicationError> = await this.commandBus.execute(
      new ReviewCardCommand(
        user.userId,
        id,
        body.rating,
        body.reviewedAt ? new Date(body.reviewedAt) : undefined,
        body.idempotencyKey,
        body.carryOnPastLimit,
      ),
    );
    return this.unwrap(result);
  }

  @Post('cards/:id/suspend')
  @HttpCode(200)
  @ApiOperation({ summary: 'Suspend a card — removes it from the due queue' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, type: ReviewCardResponse })
  @ApiResponse({ status: 404 })
  @ApiResponse({ status: 403 })
  async suspendCard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ReviewCardResponse> {
    const result: Result<ReviewCardDto, SrsApplicationError> = await this.commandBus.execute(
      new SuspendCardCommand(user.userId, id),
    );
    return this.unwrap(result);
  }

  @Post('cards/:id/unsuspend')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Unsuspend a card — marks it as due immediately',
    description: 'Card state is restored to REVIEW and dueAt is set to now.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, type: ReviewCardResponse })
  @ApiResponse({ status: 404 })
  @ApiResponse({ status: 403 })
  async unsuspendCard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ReviewCardResponse> {
    const result: Result<ReviewCardDto, SrsApplicationError> = await this.commandBus.execute(
      new UnsuspendCardCommand(user.userId, id),
    );
    return this.unwrap(result);
  }

  // ─── Skip-known introduction (plan 21 §4) ────────────────────────────────────

  @Post('cards/introduce')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Introduce a single SRS card',
    description:
      'Idempotent: returns the existing card if one already exists for this content. ' +
      'Pass `seedKind` to seed the card directly in REVIEW (skip-known) instead of NEW — ' +
      'used by the per-vocabulary-list know/new tap-through and placement-test outcomes. ' +
      'Never refused by the daily new-card budget: once today’s is spent, a non-seeded ' +
      'card is still created, with its first review (`dueAt`) on the next day that has room.',
  })
  @ApiResponse({ status: 200, type: ReviewCardResponse })
  async introduceCard(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: IntroduceCardRequest,
  ): Promise<ReviewCardResponse> {
    const result: Result<ReviewCardDto, SrsApplicationError> = await this.commandBus.execute(
      new IntroduceCardCommand(user.userId, body.contentType, body.contentId, body.seedKind),
    );
    return this.unwrap(result);
  }

  @Post('cards/bulk-introduce')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Introduce every item of a vocabulary list as SRS cards',
    description:
      'Pass `seedKind` to seed every card directly in REVIEW (skip-known) — used for the ' +
      '"skip all as known" shortcut on a vocabulary list. Omit to introduce items normally.',
  })
  @ApiResponse({ status: 200, type: BulkIntroduceResponse })
  async bulkIntroduce(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: BulkIntroduceRequest,
  ): Promise<BulkIntroduceResponse> {
    const result: Result<BulkIntroduceResult, Error> = await this.commandBus.execute(
      new BulkIntroduceFromVocabularyListCommand(user.userId, body.vocabularyListId, body.seedKind),
    );
    if (result.isFail) {
      throw new UnprocessableEntityException(result.error.message);
    }
    return result.value;
  }

  // ─── Grammar atoms (plan 85) ─────────────────────────────────────────────────

  @Post('atoms/:atomId/add')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Add a reached grammar atom to review',
    description:
      'The "worth repeating — add to review?" offer after a check (plan 85, step 6). Only an ' +
      'atom the learner has reached in `courseId` may be added — the same reading that ' +
      'builds the catalogue a model may point a mistake at. Idempotent: an existing card, ' +
      'suspended included, is returned unchanged. The card is a shadow card until plan 63 ' +
      'phase 7: it is scheduled, flags pull it in, but `GET srs/due` does not list it yet, ' +
      'and it is not charged to the daily new-card budget.',
  })
  @ApiParam({
    name: 'atomId',
    description: 'grammar_rule_atom id: a UUID or a catalogue key `<language>:<topic>.<atom>`',
    example: 'nb:passive.s-form',
  })
  @ApiResponse({ status: 200, type: ReviewCardResponse })
  @ApiResponse({ status: 422, description: 'The learner has not reached this atom in the course' })
  @ApiResponse({
    status: 503,
    description: 'Course coverage unavailable for part of the course — retry later',
  })
  async addReachedAtom(
    @CurrentUser() user: AuthenticatedUser,
    @Param('atomId', ParseGrammarAtomIdPipe) atomId: string,
    @Body() body: AddReachedAtomRequest,
  ): Promise<ReviewCardResponse> {
    const result: Result<ReviewCardDto, SrsApplicationError> = await this.commandBus.execute(
      new AddReachedAtomCommand(user.userId, atomId, body.courseId),
    );
    return this.unwrap(result);
  }

  @Post('placement/apply')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Apply a placement result — seeds all course vocabulary as DIAGNOSTIC_KNOWN',
    description:
      'Walks the course container recursively, collects all vocabulary lists, and seeds every ' +
      "item as DIAGNOSTIC_KNOWN so the learner's SRS queue skips vocabulary they already know.",
  })
  async applyPlacement(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { courseId: string; placedLevel: string },
  ): Promise<ApplyPlacementResult> {
    const result = await this.commandBus.execute<
      ApplyPlacementCommand,
      Result<ApplyPlacementResult, Error>
    >(new ApplyPlacementCommand(user.userId, body.courseId, body.placedLevel));

    if (result.isFail) {
      throw new UnprocessableEntityException(result.error.message);
    }
    return result.value;
  }

  // ─── Error mapping ────────────────────────────────────────────────────────────

  private unwrap<T>(result: Result<T, SrsApplicationError>): T {
    if (result.isOk) return result.value;
    const err = result.error;
    if (err instanceof SrsCardNotFoundError) throw new NotFoundException(err.message);
    if (err instanceof SrsCardUnauthorizedError) throw new ForbiddenException(err.message);
    if (err instanceof SrsCardSuspendedError) throw new UnprocessableEntityException(err.message);
    if (err instanceof SrsAtomCoverageUnavailableError) {
      throw new ServiceUnavailableException(err.message);
    }
    if (err instanceof SrsReviewLimitError) {
      throw new HttpException(err.message, HttpStatus.TOO_MANY_REQUESTS);
    }
    throw new UnprocessableEntityException((err as Error).message);
  }
}
