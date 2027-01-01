import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiExcludeController } from '@nestjs/swagger';
import { InternalAuthGuard } from '../../../../common/guards/internal-auth.guard.js';
import { Public } from '../../../../common/decorators/public.decorator.js';
import type { Result } from '../../../../shared/kernel/result.js';
import { TaggableEntityType } from '../../../../shared/access-control/domain/types/taggable-entity-type.js';
import { VisibilityCheckerService } from '../../../../shared/access-control/domain/services/visibility-checker.service.js';
import { EntityResolverRegistry } from '../../../../shared/access-control/infrastructure/registry/entity-resolver-registry.js';

import {
  GetAssistGrammarRuleQuery,
  GetAssistUnitMaterialQuery,
  LookupAssistWordQuery,
} from '../../application/queries/assist-material/assist-material.query.js';
import type {
  AssistGrammarRule,
  AssistUnitMaterial,
  AssistWordLookup,
} from '../../application/queries/assist-material/assist-material.projection.js';

import { ListRelationsBySourceQuery } from '../../../content-relation/application/queries/list-relations-by-source/list-relations-by-source.query.js';
import { ListRelationsByTargetQuery } from '../../../content-relation/application/queries/list-relations-by-target/list-relations-by-target.query.js';
import { ListContentRelationsRequestDto } from '../../../content-relation/presentation/dto/requests/list-content-relations.request.dto.js';
import { ContentRelationResponseDto } from '../../../content-relation/presentation/dto/responses/content-relation.response.dto.js';
import type { ContentRelationEntity } from '../../../content-relation/domain/entities/content-relation.entity.js';

import { GetRulePoolQuery } from '../../../grammar-rule/application/queries/get-rule-pool/get-rule-pool.query.js';
import type { RulePool } from '../../../grammar-rule/application/queries/get-rule-pool/get-rule-pool.handler.js';

import { GetExerciseEnvelopeQuery } from '../../../exercise/application/queries/get-exercise-envelope/get-exercise-envelope.query.js';
import { GetExerciseTemplateByCodeQuery } from '../../../exercise-template/application/queries/get-exercise-template-by-code/get-exercise-template-by-code.query.js';
import { CreateExerciseCommand } from '../../../exercise/application/commands/create-exercise/create-exercise.command.js';
import { DeleteExerciseCommand } from '../../../exercise/application/commands/delete-exercise/delete-exercise.command.js';
import { SetItemTargetsCommand } from '../../../exercise/application/commands/set-item-targets/set-item-targets.command.js';
import { AtomType, TargetRole } from '../../../exercise/domain/value-objects/atom-type.vo.js';
import { DifficultyLevel } from '../../../container/domain/value-objects/difficulty-level.vo.js';
import { Visibility } from '../../../container/domain/value-objects/visibility.vo.js';
import { InternalCreateExerciseRequestDto } from '../dto/internal-create-exercise.request.dto.js';
import { MediaInUseRequestDto } from '../dto/media-in-use.request.dto.js';
import { NarrateCourseCommand } from '../../application/narration/narrate-course.command.js';
import type { CourseNarrationReport } from '../../application/narration/course-narration.types.js';
import { NarrateCourseRequestDto } from '../dto/narrate-course.request.dto.js';
import { GetReadableWordQuery } from '../../application/queries/get-readable-word/get-readable-word.query.js';
import type { ReadableWord } from '../../application/queries/get-readable-word/get-readable-word.handler.js';
import { WordLevelsRequestDto } from '../dto/word-levels.request.dto.js';
import { GetWordLevelsQuery } from '../../application/queries/get-word-levels/get-word-levels.query.js';
import type { WordLevel } from '../../application/queries/get-word-levels/get-word-levels.handler.js';
import { GetGrammarCatalogQuery } from '../../../grammar-catalog/application/queries/get-grammar-catalog/get-grammar-catalog.query.js';
import type { GrammarCatalog } from '../../../grammar-catalog/application/queries/get-grammar-catalog/get-grammar-catalog.handler.js';
import { GetMediaInUseQuery } from '../../application/queries/get-media-in-use/get-media-in-use.query.js';
import type { ExerciseTemplateEntity } from '../../../exercise-template/domain/entities/exercise-template.entity.js';
import type { ExerciseTemplateDomainError } from '../../../exercise-template/domain/exceptions/exercise-template-domain.exceptions.js';
import { publicAddress } from '../../../../shared/grammar-atoms/atom-address.js';
import { DescribeAtomsQuery } from '../../../exercise/application/queries/describe-atoms/describe-atoms.query.js';
import { GetAtomCoverageQuery } from '../../../container/application/queries/get-atom-coverage/get-atom-coverage.query.js';
import { GetGrammarAtomCatalogQuery } from '../../application/queries/grammar-atom-catalog/grammar-atom-catalog.query.js';
import type { GrammarAtomCatalog } from '../../application/queries/grammar-atom-catalog/grammar-atom-catalog.handler.js';
import { GetSoundAtomCatalogQuery } from '../../application/queries/sound-atom-catalog/sound-atom-catalog.query.js';
import type { SoundAtomCatalog } from '../../application/queries/sound-atom-catalog/sound-atom-catalog.handler.js';
import { GetSoundAtomDrillQuery } from '../../application/queries/sound-atom-drill/sound-atom-drill.query.js';
import type { SoundAtomDrillSet } from '../../application/queries/sound-atom-drill/sound-atom-drill.handler.js';
import type { AtomCoverageResult } from '../../../container/application/queries/get-atom-coverage/get-atom-coverage.handler.js';
import type { AtomDescriptor } from '../../../exercise/domain/repositories/exercise-item-target.repository.interface.js';
import type { ExerciseEnvelope } from '../../../exercise/application/queries/get-exercise-envelope/get-exercise-envelope.handler.js';
import type { ExerciseDomainError } from '../../../exercise/domain/exceptions/exercise-domain.exceptions.js';
import { throwHttpException } from '../../../exercise/presentation/utils/domain-error.mapper.js';

import { GetCanDoDescriptorsByModuleQuery } from '../../../can-do/application/queries/get-descriptors-by-module/get-descriptors-by-module.query.js';
import { GetCanDoDescriptorsByIdsQuery } from '../../../can-do/application/queries/get-descriptors-by-ids/get-descriptors-by-ids.query.js';
import type { CanDoDescriptorEntity } from '../../../can-do/domain/entities/can-do-descriptor.entity.js';
import { CanDoDescriptorResponse } from '../../../can-do/presentation/dto/can-do-descriptor.dto.js';

import { GetExpandedModuleQuery } from '../../application/queries/get-expanded-module/get-expanded-module.query.js';
import type { ExpandedModulePayload } from '../../application/queries/get-expanded-module/get-expanded-module.handler.js';

import { GetVocabularyItemForDisplayQuery } from '../../../vocabulary/application/queries/get-vocabulary-item-for-display/get-vocabulary-item-for-display.query.js';
import type { VocabularyItemDisplayResult } from '../../../vocabulary/application/dto/vocabulary-item-display-result.js';
import { BatchGetVocabularyItemsForDisplayQuery } from '../../../vocabulary/application/queries/batch-get-vocabulary-items-for-display/batch-get-vocabulary-items-for-display.query.js';
import { BatchGetVocabularyItemsForDisplayRequestDto } from '../../../vocabulary/presentation/dto/requests/batch-get-vocabulary-items-for-display.request.dto.js';
import { GetVocabularyListQuery } from '../../../vocabulary/application/queries/get-vocabulary-list/get-vocabulary-list.query.js';
import { GetVocabularyListItemsQuery } from '../../../vocabulary/application/queries/get-vocabulary-list-items/get-vocabulary-list-items.query.js';
import { VocabularyListResponseDto } from '../../../vocabulary/presentation/dto/responses/vocabulary-list.response.dto.js';
import type { VocabularyListEntity } from '../../../vocabulary/domain/entities/vocabulary-list.entity.js';
import type { VocabularyItemEntity } from '../../../vocabulary/domain/entities/vocabulary-item.entity.js';
import type { PaginatedResult } from '../../../../shared/kernel/pagination.js';

import { GetGlossarySuggestionsQuery } from '../../application/queries/get-glossary-suggestions/get-glossary-suggestions.query.js';
import type { GlossarySuggestion } from '../../application/queries/get-glossary-suggestions/get-glossary-suggestions.handler.js';

import { GetPreflightQuery } from '../../application/queries/get-preflight/get-preflight.query.js';
import { GetPublishStatesQuery } from '../../../container/application/queries/get-publish-states/get-publish-states.query.js';
import type { ContainerPublishSummary } from '../../../container/application/queries/get-publish-states/get-publish-states.handler.js';
import type { PreflightResult } from '../../application/queries/get-preflight/get-preflight.handler.js';

import { GetLeafItemsQuery } from '../../../container/application/queries/get-leaf-items/get-leaf-items.query.js';
import type { LeafItem } from '../../../container/application/queries/get-leaf-items/get-leaf-items.handler.js';
import { GetContainerQuery } from '../../../container/application/queries/get-container/get-container.query.js';
import { GetCourseOutlineQuery } from '../../../container/application/queries/get-course-outline/get-course-outline.query.js';
import type { CourseOutlineResult } from '../../../container/application/queries/get-course-outline/get-course-outline.handler.js';

import { GetContainerCoverageQuery } from '../../../container/application/queries/get-container-coverage/get-container-coverage.query.js';
import type { ContainerCoverageResult } from '../../../container/application/queries/get-container-coverage/get-container-coverage.handler.js';
import type { GetContainerResult } from '../../../container/application/queries/get-container/get-container.handler.js';
import type { ContainerDomainError } from '../../../container/domain/exceptions/container-domain.exceptions.js';

import { GetModuleReaderStructureQuery } from '../../application/queries/get-module-reader-structure/get-module-reader-structure.query.js';
import type { ModuleReaderStructureResult } from '../../application/queries/get-module-reader-structure/get-module-reader-structure.handler.js';

import { GetExercisePlacementQuery } from '../../application/queries/get-exercise-placement/get-exercise-placement.query.js';
import type { ExercisePlacementResult } from '../../application/queries/get-exercise-placement/get-exercise-placement.handler.js';

import { GetContainerReviewAiPolicyQuery } from '../../../container/application/queries/get-review-ai-policy/get-container-review-ai-policy.query.js';
import type { ContainerReviewAiPolicyResult } from '../../../container/application/queries/get-review-ai-policy/get-container-review-ai-policy.handler.js';

// Service-to-service routes only — @Public() exempts them from the global
// JwtAuthGuard (APP_GUARD runs before any controller-level guard), and
// InternalAuthGuard takes over instead, requiring x-internal-token. Excluded
// from the public Swagger doc.
/** Page size used when walking a vocabulary list's items internally. */
const INTERNAL_ITEMS_PAGE_SIZE = 200;

/**
 * How another service names a piece of content, and how this one does.
 *
 * Learning Service speaks `ContentRef` — `EXERCISE`, `LESSON`, … — because that is what
 * an assignment stores. The mapping lives here rather than at the caller so that the
 * wire contract is a name and not a private enum value.
 */
const CONTENT_TYPE_TO_ENTITY: Record<string, TaggableEntityType> = {
  CONTAINER: TaggableEntityType.CONTAINER,
  LESSON: TaggableEntityType.LESSON,
  VOCABULARY_LIST: TaggableEntityType.VOCABULARY_LIST,
  GRAMMAR_RULE: TaggableEntityType.GRAMMAR_RULE,
  EXERCISE: TaggableEntityType.EXERCISE,
};

@ApiExcludeController()
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal')
export class InternalController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
    private readonly visibility: VisibilityCheckerService,
    private readonly entities: EntityResolverRegistry,
  ) {}

  /**
   * May this learner see this piece of content — the question Learning Service asks
   * before it puts something on somebody's homework list.
   *
   * **This route did not exist**, and its absence was invisible: the caller could not
   * tell a 404 from a refusal, so it read every answer as "not visible" and quietly
   * dropped every learner from every group assignment. Assignments on a course the whole
   * class was enrolled in came back empty, with a warning line per student and a 201.
   *
   * The verdict is the same `VisibilityCheckerService` every guarded route runs, given a
   * user with no platform-admin powers: a service asking on someone's behalf must not be
   * able to see more than that someone. A missing entity is a 404 and stays
   * distinguishable from `isVisible: false`, which is a fact about the person.
   */
  @Get('content-items/:type/:id/visibility')
  async checkVisibility(
    @Param('type') type: string,
    @Param('id') id: string,
    @Query('userId') userId: string,
  ): Promise<{ isVisible: boolean; reason?: string; title: string | null }> {
    if (!userId) throw new BadRequestException('userId query parameter is required');

    const entityType = CONTENT_TYPE_TO_ENTITY[type.toUpperCase()];
    if (!entityType) throw new BadRequestException(`Unknown content type: '${type}'`);

    const entity = await this.entities.resolve(entityType, id);
    if (!entity) throw new NotFoundException(`No ${type} with id ${id}`);

    const decision = await this.visibility.canAccess(
      { userId, roles: [], isPlatformAdmin: false },
      entity,
      'view',
    );

    // The title rides along — the caller creating an assignment names it in the learner's
    // notification without a second round trip (VoxOrd plan 06, step 6b).
    return {
      isVisible: decision.allowed,
      ...(decision.reason && { reason: decision.reason }),
      title: entity.title ?? null,
    };
  }

  @Get('content-relations')
  async listContentRelations(
    @Query() dto: ListContentRelationsRequestDto,
  ): Promise<ContentRelationResponseDto[]> {
    const hasSource = !!dto.sourceType && !!dto.sourceId;
    const hasTarget = !!dto.targetType && !!dto.targetId;

    if (hasSource === hasTarget) {
      throw new BadRequestException(
        'Provide either (sourceType, sourceId) or (targetType, targetId), not both or neither',
      );
    }

    const relations = hasSource
      ? await this.queryBus.execute<ListRelationsBySourceQuery, ContentRelationEntity[]>(
          new ListRelationsBySourceQuery(dto.sourceType!, dto.sourceId!, dto.relationKind),
        )
      : await this.queryBus.execute<ListRelationsByTargetQuery, ContentRelationEntity[]>(
          new ListRelationsByTargetQuery(dto.targetType!, dto.targetId!, dto.relationKind),
        );

    return relations.map((r) => ContentRelationResponseDto.fromEntity(r));
  }

  @Get('exercises/:id')
  async getExerciseEnvelope(
    @Param('id') id: string,
    @Query('language') language?: string,
    @Query('mode') mode?: string,
  ): Promise<ExerciseEnvelope> {
    const result = await this.queryBus.execute<
      GetExerciseEnvelopeQuery,
      Result<ExerciseEnvelope, ExerciseDomainError>
    >(new GetExerciseEnvelopeQuery(id, language, mode));

    if (result.isFail) throwHttpException(result.error);
    return result.value;
  }

  /**
   * One exercise template, by the code a document names it with (plan 63 phase 9).
   *
   * The public route takes an id, which is what a builder holds after listing the
   * templates. A caller holding only a *document* has no id to offer — and that is the
   * Exercise Engine assembling a disposable task around a template code. Its answer
   * schema and default check settings have to come from here rather than be carried on
   * the task, or a probe would be validated against a snapshot of a template while every
   * catalogue exercise is validated against the template itself.
   */
  @Get('exercise-templates/:code')
  async getExerciseTemplateByCode(@Param('code') code: string): Promise<{
    code: string;
    contentSchema: unknown;
    answerSchema: unknown;
    defaultCheckSettings: Record<string, unknown>;
    supportedLanguages: string[] | null;
    isActive: boolean;
  }> {
    const result = await this.queryBus.execute<
      GetExerciseTemplateByCodeQuery,
      Result<ExerciseTemplateEntity, ExerciseTemplateDomainError>
    >(new GetExerciseTemplateByCodeQuery(code));

    if (result.isFail) throwHttpException(result.error);
    const template = result.value;

    return {
      code: template.code,
      contentSchema: template.contentSchema,
      answerSchema: template.answerSchema,
      defaultCheckSettings: template.defaultCheckSettings ?? {},
      supportedLanguages: template.supportedLanguages,
      isActive: template.isActive,
    };
  }

  /**
   * Put an exercise in the catalogue on behalf of a person (plan 63 phase 9, step 4).
   *
   * The one write on this controller, and it exists for one gesture: a disposable task
   * that turned out to be worth keeping. The Exercise Engine holds those — they never
   * reach Content Service otherwise — so promotion has to be a call in this direction.
   *
   * It is deliberately the *narrow* shape of authoring rather than the full one. The
   * exercise is private and owned by the named person, whatever else the caller might
   * have asked for: this service cannot check whether that person may write into a
   * school, and a service token is not a reason to believe they can. Everything else an
   * author does with it afterwards — sharing it, putting it in a course, adding it to a
   * rule's pool — goes through the routes that do check.
   *
   * All or nothing. The addresses are the point of promoting a probe rather than
   * retyping it, so an exercise whose targets could not be written is rolled back rather
   * than left as a plausible-looking exercise about nothing.
   */
  @Post('exercises')
  @HttpCode(HttpStatus.CREATED)
  async createExerciseForUser(
    @Body() dto: InternalCreateExerciseRequestDto,
  ): Promise<{ exerciseId: string }> {
    const created = await this.commandBus.execute<
      CreateExerciseCommand,
      Result<{ exerciseId: string }, ExerciseDomainError | ExerciseTemplateDomainError>
    >(
      new CreateExerciseCommand(
        dto.ownerUserId,
        await this.templateIdForCode(dto.templateCode),
        dto.targetLanguage,
        dto.difficultyLevel as DifficultyLevel,
        dto.content,
        dto.expectedAnswers ?? {},
        Visibility.PRIVATE,
        dto.answerCheckSettings,
        undefined,
        undefined,
        dto.sourceLanguage,
      ),
    );

    if (created.isFail) throwHttpException(created.error);
    const { exerciseId } = created.value;

    // Grouped by item, because that is the unit the command replaces: one call per item
    // saying everything that item is about.
    const byItem = new Map<
      string | null,
      Array<{ atomType: AtomType; atomId: string; role: TargetRole }>
    >();
    for (const target of dto.targets ?? []) {
      const key = target.itemKey ?? null;
      const list = byItem.get(key) ?? [];
      list.push({
        atomType: target.atomType as AtomType,
        atomId: target.atomId,
        role: target.role as TargetRole,
      });
      byItem.set(key, list);
    }

    for (const [itemKey, targets] of byItem) {
      const addressed = await this.commandBus.execute<
        SetItemTargetsCommand,
        Result<void, ExerciseDomainError>
      >(new SetItemTargetsCommand(dto.ownerUserId, exerciseId, itemKey, targets));

      if (addressed.isFail) {
        await this.commandBus.execute(new DeleteExerciseCommand(dto.ownerUserId, exerciseId));
        throwHttpException(addressed.error);
      }
    }

    return { exerciseId };
  }

  private async templateIdForCode(code: string): Promise<string> {
    const result = await this.queryBus.execute<
      GetExerciseTemplateByCodeQuery,
      Result<ExerciseTemplateEntity, ExerciseTemplateDomainError>
    >(new GetExerciseTemplateByCodeQuery(code));

    if (result.isFail) throwHttpException(result.error);
    return result.value.id;
  }

  /** The rule's atoms beside its pool since plan 91, 1.8-211; the path keeps its old name. */
  @Get('grammar-rules/:id/pool-exercise-ids')
  getRulePool(@Param('id') ruleId: string): Promise<RulePool> {
    return this.queryBus.execute<GetRulePoolQuery, RulePool>(new GetRulePoolQuery(ruleId));
  }

  /**
   * Which of these assets content still names (a lesson body, a cover, vocabulary audio) —
   * media-service asks before removing a replaced narration (plan 74) or an orphaned upload
   * (plan 76). POST because the list does not fit a query string.
   */
  @Post('media/in-use')
  @HttpCode(HttpStatus.OK)
  async getMediaInUse(@Body() dto: MediaInUseRequestDto): Promise<{ inUse: string[] }> {
    const inUse = await this.queryBus.execute<GetMediaInUseQuery, string[]>(new GetMediaInUseQuery(dto.assetIds));
    return { inUse };
  }

  /**
   * Narrate a course's text lessons by speech synthesis (plan 74, phase 4). A DRY RUN unless
   * `dryRun=false` is passed explicitly: a real run writes lesson bodies, and a body is shared
   * by the draft and the published version, so students see the change at once. Recordings
   * made by people are never touched. `limit` caps how many variants one real run narrates; `force=true` also re-speaks synthesized
   * narrations that are up to date (after the pace or voice changed).
   * The run is synchronous and takes about as long as the speech it asks for.
   */
  @Post('courses/:courseId/narration')
  @HttpCode(HttpStatus.OK)
  async narrateCourse(
    @Param('courseId') courseId: string,
    @Query('dryRun') dryRun?: string,
    @Query('limit') limit?: string,
    @Query('force') force?: string,
    @Body() body?: NarrateCourseRequestDto,
  ): Promise<CourseNarrationReport> {
    const parsedLimit = limit === undefined ? undefined : Number.parseInt(limit, 10);
    if (parsedLimit !== undefined && (!Number.isInteger(parsedLimit) || parsedLimit < 1)) {
      throw new BadRequestException('limit must be a positive integer');
    }
    return this.commandBus.execute(
      new NarrateCourseCommand(courseId, {
        dryRun: dryRun !== 'false',
        limit: parsedLimit,
        force: force === 'true',
        speakerVoices: body?.speakerVoices,
        lessonIds: body?.lessonIds,
      }),
    );
  }

  @Get('lessons/:id/glossary-suggestions')
  async getGlossarySuggestions(
    @Param('id') lessonId: string,
    @Query('language') language = 'nb',
  ): Promise<GlossarySuggestion[]> {
    return this.queryBus.execute(new GetGlossarySuggestionsQuery(lessonId, language));
  }

  @Get('vocabulary-items/:id')
  async getVocabularyItem(
    @Param('id') id: string,
    @Query('language') language = 'en',
    @Query('includeExamples') includeExamples = 'true',
    @Query('examplesLimit') examplesLimit = '3',
    @Query('knownLanguages') knownLanguages?: string,
  ): Promise<VocabularyItemDisplayResult> {
    const langs = knownLanguages ? knownLanguages.split(',') : [language];
    const result = await this.queryBus.execute<
      GetVocabularyItemForDisplayQuery,
      Result<VocabularyItemDisplayResult, string>
    >(
      new GetVocabularyItemForDisplayQuery(
        id,
        language,
        includeExamples !== 'false',
        Number(examplesLimit),
        false,
        langs,
      ),
    );
    if (result.isFail) throw new NotFoundException(`Vocabulary item ${id} not found`);
    return result.value;
  }

  /**
   * The word behind an id for one learner — its text and language, when they may read it
   * (plan 106, К3). The exercise engine has a card's take heard against this text. Unknown,
   * deleted and somebody else's are one 404.
   */
  @Get('vocabulary-items/:id/readable')
  async getReadableWord(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('userId', ParseUUIDPipe) userId: string,
  ): Promise<ReadableWord> {
    const word = await this.queryBus.execute<GetReadableWordQuery, ReadableWord | null>(
      new GetReadableWordQuery(id, userId),
    );
    if (word === null) throw new NotFoundException(`Vocabulary item ${id} not found`);
    return word;
  }

  // Batch variant of the route above. Learning Service uses it to enrich a due
  // SRS queue with word text in one round trip; the public equivalent is nested
  // under a list id, which an SRS card (item id only) cannot supply.
  @Post('vocabulary-items/batch-display')
  @HttpCode(200)
  async batchGetVocabularyItems(
    @Body() dto: BatchGetVocabularyItemsForDisplayRequestDto,
  ): Promise<VocabularyItemDisplayResult[]> {
    const result = await this.queryBus.execute<
      BatchGetVocabularyItemsForDisplayQuery,
      Result<VocabularyItemDisplayResult[], unknown>
    >(
      new BatchGetVocabularyItemsForDisplayQuery(
        dto.vocabularyItemIds,
        dto.translationLanguage,
        dto.includeExamples ?? false,
        dto.examplesLimit ?? 3,
        dto.examplesRandom ?? false,
        dto.studentKnownLanguages ?? [],
      ),
    );

    if (result.isFail) throw new BadRequestException('Failed to load vocabulary items');
    return result.value;
  }

  // The level of each word, taken from its list (plan 105, step 1). Learning Service holds a
  // learner's word cards by item id and counts them per level. Personal lists are left out.
  @Post('vocabulary-items/levels')
  @HttpCode(200)
  async getWordLevels(@Body() dto: WordLevelsRequestDto): Promise<WordLevel[]> {
    return this.queryBus.execute<GetWordLevelsQuery, WordLevel[]>(
      new GetWordLevelsQuery(dto.vocabularyItemIds),
    );
  }

  // analytics-service reports about atoms and holds only their addresses: an address
  // travels through the event stream as two strings and nothing more. Without this it
  // would either draw uuids on a teacher's screen or keep a copy of the catalogue.
  // Addresses that resolve to nothing are absent from the answer, not an error — a
  // retired atom is an ordinary thing for an old record to point at. A grammar atom may be asked
  // about by a course uuid (its author's title) or a catalogue key (the title in `locale`).
  @Post('atoms/describe')
  @HttpCode(200)
  async describeAtoms(
    @Body() dto: { refs?: Array<{ atomType: string; atomId: string }>; locale?: string },
  ): Promise<AtomDescriptor[]> {
    const refs = dto.refs ?? [];
    if (refs.length > 500) throw new BadRequestException('At most 500 atoms per request');
    return this.queryBus.execute<DescribeAtomsQuery, AtomDescriptor[]>(
      new DescribeAtomsQuery(refs, typeof dto.locale === 'string' ? dto.locale : 'en'),
    );
  }

  // Learning Service reads list metadata for the auto-add-to-SRS flag
  // (vocabulary-enrollment consumer) — the public route is JWT + visibility
  // guarded, which service-to-service traffic cannot satisfy.
  @Get('vocabulary-lists/:id')
  async getVocabularyList(@Param('id') id: string): Promise<VocabularyListResponseDto> {
    const result = await this.queryBus.execute<
      GetVocabularyListQuery,
      Result<VocabularyListEntity, unknown>
    >(new GetVocabularyListQuery(id));

    if (result.isFail) throw new NotFoundException(`Vocabulary list ${id} not found`);
    return VocabularyListResponseDto.from(result.value);
  }

  // Every item id in the list, unpaginated: SRS seeding
  // (BulkIntroduceFromVocabularyList) needs the whole list, not a page.
  @Get('vocabulary-lists/:id/items')
  async getVocabularyListItems(
    @Param('id') id: string,
  ): Promise<Array<{ id: string; word: string; position: number }>> {
    const items: Array<{ id: string; word: string; position: number }> = [];

    for (let page = 1; ; page++) {
      const result = await this.queryBus.execute<
        GetVocabularyListItemsQuery,
        Result<PaginatedResult<VocabularyItemEntity>, unknown>
      >(new GetVocabularyListItemsQuery(id, page, INTERNAL_ITEMS_PAGE_SIZE));

      if (result.isFail) throw new NotFoundException(`Vocabulary list ${id} not found`);

      for (const item of result.value.items) {
        items.push({ id: item.id, word: item.word, position: item.position });
      }

      if (page >= result.value.totalPages || result.value.items.length === 0) break;
    }

    return items;
  }

  @Get('can-do/descriptors')
  async getCanDoDescriptorsByIds(@Query('ids') ids?: string): Promise<CanDoDescriptorResponse[]> {
    if (!ids) return [];
    const idList = ids
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const descriptors = await this.queryBus.execute<
      GetCanDoDescriptorsByIdsQuery,
      CanDoDescriptorEntity[]
    >(new GetCanDoDescriptorsByIdsQuery(idList));
    return descriptors.map(CanDoDescriptorResponse.fromEntity);
  }

  @Get('modules/:id/can-do')
  async getModuleCanDo(@Param('id') moduleId: string): Promise<CanDoDescriptorResponse[]> {
    const descriptors = await this.queryBus.execute<
      GetCanDoDescriptorsByModuleQuery,
      CanDoDescriptorEntity[]
    >(new GetCanDoDescriptorsByModuleQuery(moduleId));
    return descriptors.map(CanDoDescriptorResponse.fromEntity);
  }

  @Get('containers/:id/leaf-items')
  async getContainerLeafItems(
    @Param('id') containerId: string,
  ): Promise<Array<{ type: string; id: string; moduleId: string | null; isRequired: boolean }>> {
    const items = await this.queryBus.execute<GetLeafItemsQuery, LeafItem[]>(
      new GetLeafItemsQuery(containerId),
    );
    return items.map((i) => ({
      type: i.itemType,
      id: i.itemId,
      moduleId: i.moduleId,
      isRequired: i.isRequired,
    }));
  }

  // scheduling-service lays a group's sessions over the course content, so it
  // needs the published course as an ordered outline: units, and the items
  // within each. Nothing published yet is answered with an empty outline rather
  // than a 404 — the course exists, it just cannot be taught from yet.
  @Get('containers/:id/outline')
  async getCourseOutline(@Param('id') id: string): Promise<CourseOutlineResult> {
    const result = await this.queryBus.execute<
      GetCourseOutlineQuery,
      Result<CourseOutlineResult, ContainerDomainError>
    >(new GetCourseOutlineQuery(id));

    if (result.isFail) throw new NotFoundException(`Container ${id} not found`);
    return result.value;
  }

  // analytics-service asks what a course trains before it names a learner's cell
  // empty: a `skill` no exercise touches is `noContent` — a fact about the course,
  // not about the learner — and only this service can tell the two apart. The
  // published composition, not the draft: the learner's grid is about the course
  // they actually have. A course with nothing published answers `available: false`
  // and empty tallies, never a course full of zeroes.
  // analytics-service asks what a *unit* teaches when it puts together the next practice
  // (plan 63 phase 8): the atoms a learner is about to meet are the only look forward the
  // assistant has, and they are a fact about the published composition of that unit.
  // The public route beside this one is guarded by visibility, which service-to-service
  // traffic cannot satisfy; the answer here is trimmed to the atoms themselves, since a
  // caller planning fifteen minutes has no use for the report's issues.
  // One row per course atom, under the address answers are kept by (plan 101, step 12): two atoms
  // linked to one catalogue atom are two rows with one `atomId` and their own `parentId`.
  @Get('containers/:id/atom-coverage')
  async getContainerAtomCoverage(@Param('id') id: string): Promise<{
    containerId: string;
    available: boolean;
    atoms: Array<{
      atomType: string;
      atomId: string;
      courseAtomId?: string;
      title: string;
      track: string;
      parentId: string | null;
      introducedBy: string[];
      focusItems: number;
      contextItems: number;
      byModality: Record<string, number>;
    }>;
  }> {
    const result = await this.queryBus.execute<
      GetAtomCoverageQuery,
      Result<AtomCoverageResult, ContainerDomainError>
    >(new GetAtomCoverageQuery(id, 'published'));

    if (result.isFail) throw new NotFoundException(`Container ${id} not found`);

    return {
      containerId: id,
      available: result.value.available,
      atoms: result.value.atoms.map((atom) => ({
        atomType: atom.atomType,
        ...publicAddress(atom.atomId, atom.catalogAtomId),
        title: atom.title,
        track: atom.track,
        parentId: atom.parentId,
        introducedBy: atom.introducedBy,
        focusItems: atom.focusItems,
        contextItems: atom.contextItems,
        byModality: atom.byModality,
      })),
    };
  }

  @Get('containers/:id/coverage')
  async getContainerCoverage(@Param('id') id: string): Promise<{
    containerId: string;
    available: boolean;
    total: number;
    bySkill: Record<string, number>;
    byFocus: Record<string, number>;
    byPair: Record<string, Record<string, number>>;
    emptySkills: string[];
  }> {
    const result = await this.queryBus.execute<
      GetContainerCoverageQuery,
      Result<ContainerCoverageResult, ContainerDomainError>
    >(new GetContainerCoverageQuery(id, 'published'));

    if (result.isFail) throw new NotFoundException(`Container ${id} not found`);

    const report = result.value.published;
    return {
      containerId: id,
      available: report?.available ?? false,
      total: report?.coverage.total ?? 0,
      bySkill: report?.coverage.bySkill ?? {},
      byFocus: report?.coverage.byFocus ?? {},
      // The table, not only its margins: a pair can be empty while neither margin is,
      // and that difference is the whole of "not taught" against "taught, unreached".
      byPair: report?.coverage.byPair ?? {},
      emptySkills: report?.coverage.emptySkills ?? [],
    };
  }

  // analytics-service projects a container directory from content.container.* events,
  // and events are not replayed: every environment restored from a dump — dev included —
  // has an empty directory and cannot answer a single question about a course by name.
  // This is what its backfill reads, one container at a time, for the handful of
  // containers analytics already has numbers about.
  @Get('containers/:id/directory')
  async getContainerDirectory(@Param('id') id: string): Promise<{
    containerId: string;
    title: string;
    lang: string;
    ownerUserId: string;
    ownerSchoolId: string | null;
    containerType: string;
  }> {
    const result = await this.queryBus.execute<
      GetContainerQuery,
      Result<GetContainerResult, ContainerDomainError>
    >(new GetContainerQuery(id, ''));

    if (result.isFail) throw new NotFoundException(`Container ${id} not found`);

    const container = result.value.container;
    return {
      containerId: id,
      title: container.title,
      lang: container.targetLanguage,
      ownerUserId: container.ownerUserId,
      ownerSchoolId: container.ownerSchoolId,
      containerType: container.containerType,
    };
  }

  /**
   * A course's review policy with the school's terms resolved (plan 80), for
   * exercise-engine deciding whether a model's verdict stands, waits or goes to a teacher.
   * Whether the school's plan allows a model is the engine's own check.
   */
  @Get('containers/:id/review-policy')
  async getContainerReviewAiPolicy(@Param('id') id: string): Promise<ContainerReviewAiPolicyResult> {
    const result = await this.queryBus.execute<
      GetContainerReviewAiPolicyQuery,
      Result<ContainerReviewAiPolicyResult, ContainerDomainError>
    >(new GetContainerReviewAiPolicyQuery(id));

    if (result.isFail) throw new NotFoundException(`Container ${id} not found`);
    return result.value;
  }

  // Learning Service's EnrollInContainerHandler reads this before creating an
  // enrollment (content-client.ts's getAccessTier); it compares the result
  // against uppercase literals ('ASSIGNED_ONLY', 'FREE_WITHIN_SCHOOL', ...),
  // so the domain's lowercase AccessTier enum value is upper-cased on the wire
  // here rather than passed through raw.
  // `maintenanceStatus` rides along (plan 90, Q5): an obsolete course takes no new
  // enrolments, and learning refuses one with 409 COURSE_OBSOLETE. Lowercase, as the
  // public course answers carry it.
  @Get('containers/:id/access-tier')
  async getContainerAccessTier(
    @Param('id') id: string,
  ): Promise<{ accessTier: string; maintenanceStatus: string }> {
    const result = await this.queryBus.execute<
      GetContainerQuery,
      Result<GetContainerResult, ContainerDomainError>
    >(new GetContainerQuery(id, ''));

    if (result.isFail) throw new NotFoundException(`Container ${id} not found`);
    const { container } = result.value;
    return {
      accessTier: container.accessTier.toUpperCase(),
      maintenanceStatus: container.maintenanceStatus,
    };
  }

  // The author's course list needs to tell "published" from "published, with
  // changes students cannot see yet" — for a page of courses at once, and
  // including modules, which are versioned independently of their course.
  @Get('containers/publish-states')
  async getPublishStates(@Query('ids') ids = ''): Promise<ContainerPublishSummary[]> {
    const containerIds = ids
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    return this.queryBus.execute<GetPublishStatesQuery, ContainerPublishSummary[]>(
      new GetPublishStatesQuery(containerIds),
    );
  }

  @Get('versions/:id/preflight')
  async getPreflight(@Param('id') versionId: string): Promise<PreflightResult> {
    return this.queryBus.execute<GetPreflightQuery, PreflightResult>(
      new GetPreflightQuery(versionId),
    );
  }

  @Get('modules/:id/expanded')
  async getExpandedModule(
    @Param('id') moduleId: string,
    @Query('language') language = 'en',
    @Query('level') level = 'A1',
  ): Promise<ExpandedModulePayload> {
    return this.queryBus.execute<GetExpandedModuleQuery, ExpandedModulePayload>(
      new GetExpandedModuleQuery(moduleId, language, level),
    );
  }

  @Get('modules/:id/reader-structure')
  async getModuleReaderStructure(
    @Param('id') moduleId: string,
  ): Promise<ModuleReaderStructureResult> {
    return this.queryBus.execute<GetModuleReaderStructureQuery, ModuleReaderStructureResult>(
      new GetModuleReaderStructureQuery(moduleId),
    );
  }

  // Exercise Engine calls this once per attempt start to snapshot which
  // course/module a submission belongs to (plan 44 §44.1).
  @Get('exercises/:id/placement')
  async getExercisePlacement(@Param('id') id: string): Promise<ExercisePlacementResult> {
    return this.queryBus.execute<GetExercisePlacementQuery, ExercisePlacementResult>(
      new GetExercisePlacementQuery(id),
    );
  }

  // ai-service's student assistant reads a course through these (plan 83, step 2): the
  // published material of a unit, a rule, a word. Each names the course and answers 404
  // for what is not published in it. Exercises come as title and template only — the
  // learner asks the assistant before handing work in, so no key may reach the model.
  // The language the course teaches, which the assistant's prompt names (plan 83, step 4e).
  @Get('assist/courses/:courseId')
  async getAssistCourse(
    @Param('courseId') courseId: string,
  ): Promise<{ courseId: string; targetLanguage: string }> {
    const result = await this.queryBus.execute<
      GetContainerQuery,
      Result<GetContainerResult, ContainerDomainError>
    >(new GetContainerQuery(courseId, ''));

    if (result.isFail) throw new NotFoundException(`Course ${courseId} not found`);
    return { courseId, targetLanguage: result.value.container.targetLanguage };
  }

  // The grammar atoms a model may point a mistake at (plan 85, step 2): every atom of the
  // course's published version, with the rule's title in the school's explanation language.
  // Which of them a learner has reached is learning-service's answer; ai-service intersects.
  @Get('courses/:courseId/grammar-atom-catalog')
  async getGrammarAtomCatalog(
    @Param('courseId') courseId: string,
    @Query('language') language = 'en',
  ): Promise<GrammarAtomCatalog> {
    return this.queryBus.execute<GetGrammarAtomCatalogQuery, GrammarAtomCatalog>(
      new GetGrammarAtomCatalogQuery(courseId, language),
    );
  }

  // The platform's grammar catalogue with the level of every atom (plan 105, step 1) — the same
  // answer and cache as the public `grammar-catalog`. A language without one: empty `topics`.
  @Get('grammar-catalog')
  async getGrammarCatalog(
    @Query('language') language?: string,
    @Query('locale') locale = 'en',
  ): Promise<GrammarCatalog> {
    if (!language) throw new BadRequestException('language query parameter is required');
    return this.queryBus.execute<GetGrammarCatalogQuery, GrammarCatalog>(
      new GetGrammarCatalogQuery(language, locale),
    );
  }

  // The `sound` atoms of a language (plan 86, step 8.1): ids as ai-service flags them
  // (`nb:kj`), texts in the asked interface locale, English where it has none.
  @Get('sound-atoms')
  async getSoundAtomCatalog(
    @Query('language') language = 'nb',
    @Query('locale') locale = 'en',
  ): Promise<SoundAtomCatalog> {
    return this.queryBus.execute<GetSoundAtomCatalogQuery, SoundAtomCatalog>(
      new GetSoundAtomCatalogQuery(language, locale),
    );
  }

  // What the pronunciation session drills scored sounds with (plan 86, step 13.2): carrier words
  // and pairs that have a reference clip, the course's short lines, the cold-start list. Plan 91,
  // phase 5: a word's `reference.framed` says whether it is said in the carrier frame (the toneme)
  // or alone (every other sound), and `rung` its place on the ladder (1 — one syllable, 2 — longer).
  // `atomIds` — comma-separated (`nb:kj,nb:sj`); omitted = every scored atom of the language.
  @Get('sound-atoms/drill')
  async getSoundAtomDrill(
    @Query('language') language = 'nb',
    @Query('atomIds') atomIds?: string,
  ): Promise<SoundAtomDrillSet> {
    const ids = (atomIds ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0);
    return this.queryBus.execute<GetSoundAtomDrillQuery, SoundAtomDrillSet>(
      new GetSoundAtomDrillQuery(language, ids),
    );
  }

  @Get('assist/courses/:courseId/units/:unitId')
  async getAssistUnitMaterial(
    @Param('courseId') courseId: string,
    @Param('unitId') unitId: string,
    @Query('language') language = 'en',
  ): Promise<AssistUnitMaterial> {
    return this.queryBus.execute<GetAssistUnitMaterialQuery, AssistUnitMaterial>(
      new GetAssistUnitMaterialQuery(courseId, unitId, language),
    );
  }

  @Get('assist/courses/:courseId/grammar-rules/:ruleId')
  async getAssistGrammarRule(
    @Param('courseId') courseId: string,
    @Param('ruleId') ruleId: string,
    @Query('language') language = 'en',
  ): Promise<AssistGrammarRule> {
    return this.queryBus.execute<GetAssistGrammarRuleQuery, AssistGrammarRule>(
      new GetAssistGrammarRuleQuery(courseId, ruleId, language),
    );
  }

  @Get('assist/words')
  async lookupAssistWord(
    @Query('lemma') lemma?: string,
    @Query('userId') userId?: string,
    @Query('language') language = 'en',
    @Query('courseId') courseId?: string,
  ): Promise<AssistWordLookup> {
    if (!lemma?.trim() || lemma.length > 100) throw new BadRequestException('lemma is required, at most 100 characters');
    if (!userId) throw new BadRequestException('userId is required');
    return this.queryBus.execute<LookupAssistWordQuery, AssistWordLookup>(
      new LookupAssistWordQuery(lemma, userId, language, courseId ?? null),
    );
  }
}
