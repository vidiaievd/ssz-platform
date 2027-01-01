import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { VisibilityGuard } from '../../../../shared/access-control/presentation/guards/visibility.guard.js';
import { SchoolClaimGuard } from '../../../../shared/access-control/presentation/guards/school-claim.guard.js';
import { RequireAccess } from '../../../../shared/access-control/presentation/decorators/require-access.decorator.js';
import { AccessGrant } from '../../../../shared/access-control/presentation/decorators/access-grant.decorator.js';
import { AccessDeniedException } from '../../../../shared/access-control/presentation/exceptions/access-denied.exception.js';
import {
  isStaffGrant,
  VisibilityCheckerService,
} from '../../../../shared/access-control/domain/services/visibility-checker.service.js';
import { AccessEntity } from '../../../../shared/access-control/presentation/decorators/access-entity.decorator.js';
import type { AccessibleEntity } from '../../../../shared/access-control/domain/types/accessible-entity.js';
import type { AccessDecision } from '../../../../shared/access-control/domain/types/access-decision.js';
import { learnerAnswerKey } from '../../domain/services/learner-answer-key.js';

// Item targets (plan 63, phase 1)
import { SetItemTargetsCommand } from '../../application/commands/set-item-targets/set-item-targets.command.js';
import { GetItemTargetsQuery } from '../../application/queries/get-item-targets/get-item-targets.query.js';
import type { ExerciseTargetsView } from '../../application/queries/get-item-targets/get-item-targets.handler.js';
import { SetItemTargetsRequestDto } from '../dto/requests/set-item-targets.request.dto.js';
import { ExerciseTargetsResponseDto } from '../dto/responses/exercise-targets.response.dto.js';
import { GetTargetSuggestionsQuery } from '../../application/queries/get-target-suggestions/get-target-suggestions.query.js';
import type { TargetSuggestionsView } from '../../application/queries/get-target-suggestions/get-target-suggestions.handler.js';
import { TargetSuggestionsResponseDto } from '../dto/responses/target-suggestions.response.dto.js';
// Course dictionary (plan 69, phase 3)
import { GetCourseDictionaryQuery } from '../../application/queries/get-course-dictionary/get-course-dictionary.query.js';
import type { CourseDictionaryEntry } from '../../domain/repositories/course-dictionary.reader.interface.js';
import { CourseDictionaryRequestDto } from '../dto/requests/course-dictionary.request.dto.js';
import { CourseDictionaryEntryResponseDto } from '../dto/responses/course-dictionary.response.dto.js';
import { TaggableEntityType } from '../../../../shared/access-control/domain/types/taggable-entity-type.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import type { Result } from '../../../../shared/kernel/result.js';
import type { PaginatedResult } from '../../../../shared/discovery/domain/types/pagination.js';

// Commands
import { CreateExerciseCommand } from '../../application/commands/create-exercise/create-exercise.command.js';
import type { CreateExerciseResult } from '../../application/commands/create-exercise/create-exercise.handler.js';
import { UpdateExerciseCommand } from '../../application/commands/update-exercise/update-exercise.command.js';
import {
  isModifiedElsewhere,
  type UpdateExerciseError,
  type UpdateExerciseResult,
} from '../../application/commands/update-exercise/update-exercise.handler.js';
import { DeleteExerciseCommand } from '../../application/commands/delete-exercise/delete-exercise.command.js';
import { SetExerciseSkillsCommand } from '../../application/commands/set-exercise-skills/set-exercise-skills.command.js';
import { UpsertExerciseInstructionCommand } from '../../application/commands/upsert-instruction/upsert-instruction.command.js';
import type { UpsertInstructionResult } from '../../application/commands/upsert-instruction/upsert-instruction.handler.js';
import { DeleteExerciseInstructionCommand } from '../../application/commands/delete-instruction/delete-instruction.command.js';

// Queries
import { GetExercisesQuery } from '../../application/queries/get-exercises/get-exercises.query.js';
import { GetExerciseQuery } from '../../application/queries/get-exercise/get-exercise.query.js';
import { GetExerciseForDisplayQuery } from '../../application/queries/get-exercise-for-display/get-exercise-for-display.query.js';
import { GetExerciseWithAnswersQuery } from '../../application/queries/get-exercise-with-answers/get-exercise-with-answers.query.js';
import { GetExerciseInstructionsQuery } from '../../application/queries/get-exercise-instructions/get-exercise-instructions.query.js';
import { GetExerciseAxesQuery } from '../../application/queries/get-exercise-axes/get-exercise-axes.query.js';
import { GetExerciseRuleLinksQuery } from '../../../grammar-rule/application/queries/get-exercise-rule-links/get-exercise-rule-links.query.js';
import type { ExerciseRuleLink } from '../../../grammar-rule/application/queries/get-exercise-rule-links/get-exercise-rule-links.handler.js';

// Domain types
import type { ExerciseDomainError } from '../../domain/exceptions/exercise-domain.exceptions.js';
import type { ExerciseTemplateDomainError } from '../../../exercise-template/domain/exceptions/exercise-template-domain.exceptions.js';
import type { ExerciseEntity } from '../../domain/entities/exercise.entity.js';
import type { ExerciseInstructionEntity } from '../../domain/entities/exercise-instruction.entity.js';
import type { DerivedProfile } from '@ssz/shared-kernel/skills';

// Request DTOs
import { CreateExerciseRequestDto } from '../dto/requests/create-exercise.request.dto.js';
import { UpdateExerciseRequestDto } from '../dto/requests/update-exercise.request.dto.js';
import { ExerciseListQueryDto } from '../dto/requests/exercise-list-query.dto.js';
import { UpsertExerciseInstructionRequestDto } from '../dto/requests/upsert-instruction.request.dto.js';
import { SetExerciseSkillsRequestDto } from '../dto/requests/set-exercise-skills.request.dto.js';

// Response DTOs
import {
  ExerciseResponseDto,
  ExerciseWithAnswersResponseDto,
} from '../dto/responses/exercise.response.dto.js';
import { ExerciseInstructionResponseDto } from '../dto/responses/exercise-instruction.response.dto.js';
import { ExerciseTextLinkResponseDto } from '../dto/responses/exercise-text-link.response.dto.js';
import { GetExerciseTextsQuery } from '../../application/queries/get-exercise-texts/get-exercise-texts.query.js';
import type { ExerciseTextLink } from '../../application/queries/get-exercise-texts/get-exercise-texts.handler.js';
import { ExerciseRuleLinkResponseDto } from '../dto/responses/exercise-rule-link.response.dto.js';
import { ExerciseAxesResponseDto } from '../dto/responses/exercise-axes.response.dto.js';
import { PaginatedResponseDto } from '../../../../shared/discovery/presentation/dto/paginated-response.dto.js';
import { ApiPaginatedResponse } from '../../../../shared/discovery/presentation/decorators/api-paginated-response.decorator.js';

// Error mapper
import { throwHttpException } from '../utils/domain-error.mapper.js';

type ExerciseError = ExerciseDomainError | ExerciseTemplateDomainError;

@ApiTags('Exercises')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('exercises')
export class ExerciseController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly access: VisibilityCheckerService,
  ) {}

  // ── Exercise CRUD ──────────────────────────────────────────────────────────

  @Post()
  @UseGuards(SchoolClaimGuard)
  @ApiOperation({ summary: 'Create a new exercise' })
  @ApiCreatedResponse({ description: 'Returns the new exercise ID' })
  async create(
    @Body() dto: CreateExerciseRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ exerciseId: string }> {
    const result = await this.commandBus.execute<
      CreateExerciseCommand,
      Result<CreateExerciseResult, ExerciseError>
    >(
      new CreateExerciseCommand(
        user.userId,
        dto.exerciseTemplateId,
        dto.targetLanguage,
        dto.difficultyLevel,
        dto.content,
        dto.expectedAnswers,
        dto.visibility,
        dto.answerCheckSettings,
        dto.ownerSchoolId,
        dto.estimatedDurationSeconds,
        dto.sourceLanguage,
      ),
    );

    if (result.isFail) throwHttpException(result.error);
    return result.value;
  }

  @Get()
  @ApiOperation({ summary: 'List exercises with optional filters' })
  @ApiPaginatedResponse(ExerciseResponseDto)
  async findAll(
    @Query() dto: ExerciseListQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaginatedResponseDto<ExerciseResponseDto>> {
    const paged = await this.queryBus.execute<GetExercisesQuery, PaginatedResult<ExerciseEntity>>(
      new GetExercisesQuery(dto, user),
    );

    return new PaginatedResponseDto({
      items: paged.items.map((e) => ExerciseResponseDto.from(e)),
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
    });
  }

  @Get(':id')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'Get an exercise by ID (no instructions)' })
  @ApiOkResponse({ type: ExerciseResponseDto })
  async findOne(@Param('id') id: string): Promise<ExerciseResponseDto> {
    const result = await this.queryBus.execute<
      GetExerciseQuery,
      Result<ExerciseEntity, ExerciseDomainError>
    >(new GetExerciseQuery(id));

    if (result.isFail) throwHttpException(result.error);
    return ExerciseResponseDto.from(result.value);
  }

  @Get(':id/display')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({
    summary: 'Get an exercise with instructions for student display (answers omitted)',
  })
  @ApiOkResponse({ type: ExerciseResponseDto })
  async findForDisplay(
    @Param('id') id: string,
    @Query('lang') preferredInstructionLanguage?: string,
  ): Promise<ExerciseResponseDto> {
    const result = await this.queryBus.execute<
      GetExerciseForDisplayQuery,
      Result<ExerciseEntity, ExerciseDomainError>
    >(new GetExerciseForDisplayQuery(id, preferredInstructionLanguage));

    if (result.isFail) throwHttpException(result.error);
    // The `lang` above is the learner's, and it decides which instruction they read
    // first — clients take `instructions[0]`. Until 06.09.2026 the parameter travelled
    // this far and was then dropped, so everyone was shown whichever instruction the
    // database happened to return first.
    return ExerciseResponseDto.from(result.value, preferredInstructionLanguage);
  }

  @Get(':id/answers')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({
    summary: 'Get an exercise with instructions and expected answers',
    description:
      'Staff (owner, school staff, collaborators, platform admin) get the key as stored. ' +
      'A learner gets it for grading on their device: `read_aloud` is refused, and ' +
      '`writing_task` comes without the model answer, the point keywords and, unless the ' +
      'rubric is shown up front, the level descriptors. Until 16.10.2026 any logged-in ' +
      'user could read any key here.',
  })
  @ApiOkResponse({ type: ExerciseWithAnswersResponseDto })
  @ApiForbiddenResponse({
    description:
      'The caller may not view the exercise; or a learner asked for `scope=draft` or a ' +
      '`read_aloud` key.',
  })
  @ApiQuery({
    name: 'scope',
    required: false,
    enum: ['live', 'draft'],
    description:
      'Which document to return. `live` (default) is what students are being served and ' +
      'what an attempt must be graded against; `draft` is the unreleased edit an editor ' +
      'has to reopen, staff only. They differ only while an author has saved something ' +
      'unpublished.',
  })
  async findWithAnswers(
    @Param('id') id: string,
    @AccessGrant() grant: AccessDecision,
    @AccessEntity() entity: AccessibleEntity,
    @CurrentUser() user: AuthenticatedUser,
    @Query('scope') scope?: string,
  ): Promise<ExerciseWithAnswersResponseDto> {
    // `live` is asked by every learner who checks an answer: the full question costs lookups, so
    // it is put only where a learner's grant would be refused.
    const staff =
      scope === 'draft'
        ? await this.access.isStaffReader(user, entity, grant)
        : isStaffGrant(grant);
    // An author's unpublished edit is for whoever reopens it in the builder, never a learner.
    if (scope === 'draft' && !staff) throw new AccessDeniedException('draft_is_staff_only');

    const result = await this.queryBus.execute<
      GetExerciseWithAnswersQuery,
      Result<ExerciseEntity, ExerciseDomainError>
    >(new GetExerciseWithAnswersQuery(id));

    if (result.isFail) throwHttpException(result.error);
    const dto = ExerciseWithAnswersResponseDto.fromWithAnswers(
      result.value,
      scope === 'draft' ? 'draft' : 'live',
    );
    if (staff) return dto;

    const key = learnerAnswerKey(dto.templateCode, dto.content, dto.expectedAnswers);
    if (key.kind === 'refused') throw new AccessDeniedException('key_not_for_learners');
    dto.expectedAnswers = key.expectedAnswers as Record<string, unknown>;
    return dto;
  }

  @Patch(':id')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'Update exercise metadata, content or answers' })
  @ApiOkResponse({
    description:
      'The new `updatedAt`. An autosaving editor sends it back as `expectedUpdatedAt` on the next write.',
  })
  @ApiConflictResponse({
    description:
      'Another author saved first: `expectedUpdatedAt` no longer matches. The body carries `currentUpdatedAt` so the client can offer to reload rather than discard what was typed.',
  })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateExerciseRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ updatedAt: Date }> {
    const result = await this.commandBus.execute<
      UpdateExerciseCommand,
      Result<UpdateExerciseResult, UpdateExerciseError>
    >(
      new UpdateExerciseCommand(
        user.userId,
        id,
        dto.difficultyLevel,
        dto.content,
        dto.expectedAnswers,
        dto.answerCheckSettings,
        dto.visibility,
        dto.estimatedDurationSeconds,
        dto.expectedUpdatedAt,
        dto.title,
      ),
    );

    if (result.isFail) {
      // The conflict is the one error that carries data, so it is thrown here rather
      // than through the mapper: `currentUpdatedAt` belongs in a field, not in prose.
      if (isModifiedElsewhere(result.error)) {
        throw new ConflictException({
          message: result.error.code,
          currentUpdatedAt: result.error.currentUpdatedAt.toISOString(),
        });
      }
      throwHttpException(result.error);
    }

    return result.value;
  }

  // ── Skill axes (plan 55) ───────────────────────────────────────────────────
  // What the exercise trains is derived, never authored by default: the whole seeded
  // catalogue carries axes without anyone tagging it. These three routes are the escape
  // hatch for the cases the derivation gets wrong, and all three answer with what the
  // exercise trains *now* rather than with what was stored.

  @Get(':id/skills')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'What this exercise trains, and where that answer came from' })
  @ApiOkResponse({ type: ExerciseAxesResponseDto })
  async findAxes(@Param('id') id: string): Promise<ExerciseAxesResponseDto> {
    const result = await this.queryBus.execute<
      GetExerciseAxesQuery,
      Result<DerivedProfile, ExerciseDomainError>
    >(new GetExerciseAxesQuery(id));

    if (result.isFail) throwHttpException(result.error);
    return ExerciseAxesResponseDto.from(result.value);
  }

  @Put(':id/skills')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'Overrule what the platform derived this exercise trains' })
  @ApiOkResponse({
    type: ExerciseAxesResponseDto,
    description: 'The axes as they now stand — `skillSource` comes back as `override`.',
  })
  async setAxes(
    @Param('id') id: string,
    @Body() dto: SetExerciseSkillsRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ExerciseAxesResponseDto> {
    const result = await this.commandBus.execute<
      SetExerciseSkillsCommand,
      Result<DerivedProfile, ExerciseDomainError>
    >(new SetExerciseSkillsCommand(user.userId, id, { skills: dto.skills, focus: dto.focus }));

    if (result.isFail) throwHttpException(result.error);
    return ExerciseAxesResponseDto.from(result.value);
  }

  @Delete(':id/skills')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'Withdraw the override and hand the exercise back to derivation' })
  @ApiOkResponse({
    type: ExerciseAxesResponseDto,
    description:
      'The derived axes, which is what the exercise trains again — not an empty answer. ' +
      'Withdrawing the override is a different act from declaring the exercise trains ' +
      'nothing, which is a PUT with two empty lists.',
  })
  async clearAxes(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ExerciseAxesResponseDto> {
    const result = await this.commandBus.execute<
      SetExerciseSkillsCommand,
      Result<DerivedProfile, ExerciseDomainError>
    >(new SetExerciseSkillsCommand(user.userId, id, null));

    if (result.isFail) throwHttpException(result.error);
    return ExerciseAxesResponseDto.from(result.value);
  }

  @Delete(':id')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete an exercise' })
  @ApiNoContentResponse()
  async remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser): Promise<void> {
    const result = await this.commandBus.execute<
      DeleteExerciseCommand,
      Result<void, ExerciseDomainError>
    >(new DeleteExerciseCommand(user.userId, id));

    if (result.isFail) throwHttpException(result.error);
  }

  // ── Instructions sub-resource ──────────────────────────────────────────────

  @Get(':id/instructions')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'List all instructions for an exercise' })
  @ApiOkResponse({ type: ExerciseInstructionResponseDto, isArray: true })
  async findInstructions(@Param('id') id: string): Promise<ExerciseInstructionResponseDto[]> {
    const result = await this.queryBus.execute<
      GetExerciseInstructionsQuery,
      Result<ExerciseInstructionEntity[], ExerciseDomainError>
    >(new GetExerciseInstructionsQuery(id));

    if (result.isFail) throwHttpException(result.error);
    return result.value.map((i) => ExerciseInstructionResponseDto.from(i));
  }

  @Post(':id/instructions')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'Create or update an instruction for a language' })
  @ApiCreatedResponse({ description: 'Returns instructionId and wasCreated flag' })
  async upsertInstruction(
    @Param('id') exerciseId: string,
    @Body() dto: UpsertExerciseInstructionRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<UpsertInstructionResult> {
    const result = await this.commandBus.execute<
      UpsertExerciseInstructionCommand,
      Result<UpsertInstructionResult, ExerciseDomainError>
    >(
      new UpsertExerciseInstructionCommand(
        user.userId,
        exerciseId,
        dto.instructionLanguage,
        dto.instructionText,
        dto.hintText,
        dto.textOverrides,
      ),
    );

    if (result.isFail) throwHttpException(result.error);
    return result.value;
  }

  @Delete(':id/instructions/:instructionId')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an exercise instruction' })
  @ApiNoContentResponse()
  async removeInstruction(
    @Param('id') exerciseId: string,
    @Param('instructionId') instructionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const result = await this.commandBus.execute<
      DeleteExerciseInstructionCommand,
      Result<void, ExerciseDomainError>
    >(new DeleteExerciseInstructionCommand(user.userId, exerciseId, instructionId));

    if (result.isFail) throwHttpException(result.error);
  }

  /**
   * Whether the caller may edit this exercise — a question, not a document.
   *
   * It exists for callers that must authorise a teacher-only action of their own before
   * taking it: the web BFF opens an exercise's review queue with it, since the queue lives
   * in exercise-engine, which knows nothing about who owns a course. `VisibilityGuard`
   * answers by refusing the request, so a 200 *is* the answer.
   */
  @Get(':id/edit-access')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'Check whether the caller may edit this exercise' })
  @ApiOkResponse({ description: '{ canEdit: true } — a refusal arrives as 403 or 404' })
  checkEditAccess(@Param('id') _id: string): { canEdit: true } {
    return { canEdit: true };
  }

  // ── Grammar rules that practise this exercise ──────────────────────────────

  /**
   * The exercise pool read from the exercise's side. Every other pool route hangs off a
   * rule, because that is how the review queue consumes it; an author editing an exercise
   * asks the opposite question, and answering it by listing the pool of every rule in the
   * course would be one request per rule.
   *
   * Guarded by the exercise, not by the rules: whoever may view the exercise may see what
   * it is practised by.
   */
  @Get(':id/grammar-rules')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({ summary: 'List the grammar rules whose pool holds this exercise' })
  @ApiOkResponse({ type: ExerciseRuleLinkResponseDto, isArray: true })
  async findRuleLinks(@Param('id') id: string): Promise<ExerciseRuleLinkResponseDto[]> {
    const links = await this.queryBus.execute<GetExerciseRuleLinksQuery, ExerciseRuleLink[]>(
      new GetExerciseRuleLinksQuery(id),
    );

    return links.map((link) => ExerciseRuleLinkResponseDto.from(link));
  }

  @Get(':id/texts')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({
    summary: 'List the texts this exercise is linked to',
    description: 'Written from the text: `PUT lessons/:id/exercises/:exerciseId`.',
  })
  @ApiOkResponse({ type: ExerciseTextLinkResponseDto, isArray: true })
  async findTexts(@Param('id') id: string): Promise<ExerciseTextLinkResponseDto[]> {
    const links = await this.queryBus.execute<GetExerciseTextsQuery, ExerciseTextLink[]>(
      new GetExerciseTextsQuery(id),
    );

    return links.map((link) => ExerciseTextLinkResponseDto.from(link));
  }

  // ── Item targets (plan 63, phase 1) ────────────────────────────────────────
  //
  // What each piece of the exercise is about. Nothing consumes these yet: the engine starts
  // carrying them in phase 2 and review cards are addressed by them in phase 5.

  @Get(':id/targets')
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({
    summary: 'What each piece of this exercise is about',
    description:
      'Every item of the document, addressed or not, resolved against the document as it ' +
      'stands now — including the unreleased edit, because that is what the builder shows. ' +
      'Broken targets are reported rather than hidden: a gap key holds a token index, so ' +
      'editing a sentence moves it.',
  })
  @ApiQuery({
    name: 'locale',
    required: false,
    example: 'uk',
    description: 'Language of the names of catalogue atoms; English when absent.',
  })
  @ApiOkResponse({ type: ExerciseTargetsResponseDto })
  async getTargets(
    @Param('id') exerciseId: string,
    @AccessGrant() grant: AccessDecision,
    @AccessEntity() entity: AccessibleEntity,
    @CurrentUser() user: AuthenticatedUser,
    @Query('locale') locale?: string,
  ): Promise<ExerciseTargetsResponseDto> {
    const result = await this.queryBus.execute<
      GetItemTargetsQuery,
      Result<ExerciseTargetsView, ExerciseDomainError>
    >(new GetItemTargetsQuery(exerciseId, typeof locale === 'string' ? locale : 'en'));

    if (result.isFail) throwHttpException(result.error);
    // What a passed speech task looks like is the reviewer's, not the learner's (plan 103).
    const staff = await this.access.isStaffReader(user, entity, grant);
    return ExerciseTargetsResponseDto.from(result.value, staff);
  }

  @Put(':id/targets')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Say what one piece of this exercise is about',
    description:
      'Replaces every target of the named item — the statement is "this gap is about these ' +
      'atoms", not "add one more". An empty array clears it.',
  })
  @ApiNoContentResponse()
  async setTargets(
    @Param('id') exerciseId: string,
    @Body() dto: SetItemTargetsRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const result = await this.commandBus.execute<
      SetItemTargetsCommand,
      Result<void, ExerciseDomainError>
    >(
      new SetItemTargetsCommand(
        user.userId,
        exerciseId,
        dto.itemKey ?? null,
        dto.targets.map((target) => ({
          atomType: target.atomType,
          atomId: target.atomId,
          role: target.role,
          criteria: target.criteria,
        })),
      ),
    );

    if (result.isFail) throwHttpException(result.error);
  }

  @Get(':id/target-suggestions')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({
    summary: 'What this exercise is probably about, item by item',
    description:
      'Proposals only — nothing is written. Built from what the catalogue already records: ' +
      'the PRACTICED_BY relations and grammar pools filled by the seed and the authoring ' +
      'panel. A word is matched to a gap through its inflected form, because a gap answering ' +
      '`stillingsannonser` for the listed `stillingsannonse` is the ordinary case rather ' +
      'than the exception.',
  })
  @ApiOkResponse({ type: TargetSuggestionsResponseDto })
  async getTargetSuggestions(
    @Param('id') exerciseId: string,
  ): Promise<TargetSuggestionsResponseDto> {
    const result = await this.queryBus.execute<
      GetTargetSuggestionsQuery,
      Result<TargetSuggestionsView, ExerciseDomainError>
    >(new GetTargetSuggestionsQuery(exerciseId));

    if (result.isFail) throwHttpException(result.error);
    return TargetSuggestionsResponseDto.from(result.value);
  }

  @Get(':id/dictionary')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.EXERCISE })
  @ApiOperation({
    summary: "The course dictionary of this exercise's course",
    description:
      'Every word of every vocabulary list the course carries — in its modules and directly — ' +
      'read from the draft of each container, or its published version where it has none, ' +
      'in course order, with the module it is introduced in. For the inflection-table ' +
      "builder's picker (plan 69 §3.8). Entries are returned as stored: the forms are spelt " +
      'into slots by the kernel, and they are suggestions, never keys. An exercise in no ' +
      'course gets an empty list.',
  })
  @ApiOkResponse({ type: [CourseDictionaryEntryResponseDto] })
  @ApiNotFoundResponse({ description: 'No such exercise, or it was deleted.' })
  @ApiForbiddenResponse({ description: 'The caller may not edit this exercise.' })
  async getCourseDictionary(
    @Param('id') exerciseId: string,
    @Query() query: CourseDictionaryRequestDto,
  ): Promise<CourseDictionaryEntryResponseDto[]> {
    const result = await this.queryBus.execute<
      GetCourseDictionaryQuery,
      Result<CourseDictionaryEntry[], ExerciseDomainError>
    >(new GetCourseDictionaryQuery(exerciseId, query.pos, query.lang));

    if (result.isFail) throwHttpException(result.error);
    return result.value.map((entry) => CourseDictionaryEntryResponseDto.from(entry));
  }
}
