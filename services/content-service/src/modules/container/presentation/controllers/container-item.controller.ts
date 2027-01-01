import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { ContainerScopeGuard } from '../guards/container-scope.guard.js';
import { VisibilityGuard } from '../../../../shared/access-control/presentation/guards/visibility.guard.js';
import { PlacementGuard } from '../../../../shared/access-control/presentation/guards/placement.guard.js';
import { PlacesMaterial } from '../../../../shared/access-control/presentation/decorators/places-material.decorator.js';
import { RequireAccess } from '../../../../shared/access-control/presentation/decorators/require-access.decorator.js';
import { TaggableEntityType } from '../../../../shared/access-control/domain/types/taggable-entity-type.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { OptionalAuth } from '../../../../common/decorators/optional-auth.decorator.js';
import { OptionalUser } from '../../../../common/decorators/optional-user.decorator.js';
import {
  CONTAINER_REPOSITORY,
  type IContainerRepository,
} from '../../domain/repositories/container.repository.interface.js';
import { assertOpenToAnonymous } from '../utils/anonymous-access.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import { AddContainerItemCommand } from '../../application/commands/add-container-item/add-container-item.command.js';
import { UpdateContainerItemCommand } from '../../application/commands/update-container-item/update-container-item.command.js';
import { RemoveContainerItemCommand } from '../../application/commands/remove-container-item/remove-container-item.command.js';
import { ReorderContainerItemsCommand } from '../../application/commands/reorder-container-items/reorder-container-items.command.js';
import { DuplicateContainerItemCommand } from '../../application/commands/duplicate-container-item/duplicate-container-item.command.js';
import type { DuplicateContainerItemResult } from '../../application/commands/duplicate-container-item/duplicate-container-item.handler.js';
import { MoveContainerItemCommand } from '../../application/commands/move-container-item/move-container-item.command.js';
import type { MoveContainerItemResult } from '../../application/commands/move-container-item/move-container-item.handler.js';
import { GetVersionItemsQuery } from '../../application/queries/get-version-items/get-version-items.query.js';
import type { VersionItemsResult } from '../../application/queries/get-version-items/get-version-items.handler.js';
import { ContainerItemType } from '../../domain/value-objects/item-type.vo.js';
import type { Result } from '../../../../shared/kernel/result.js';
import { ContainerDomainError } from '../../domain/exceptions/container-domain.exceptions.js';
import {
  ContainerItemResponseDto,
  DuplicatedContainerItemResponseDto,
  MovedContainerItemResponseDto,
} from '../dto/responses/container-item.response.dto.js';
import { AddContainerItemRequestDto } from '../dto/requests/add-container-item.request.dto.js';
import { UpdateContainerItemRequestDto } from '../dto/requests/update-container-item.request.dto.js';
import { ReorderItemsRequestDto } from '../dto/requests/reorder-items.request.dto.js';
import { MoveContainerItemRequestDto } from '../dto/requests/move-container-item.request.dto.js';
import { throwHttpException } from '../utils/domain-error.mapper.js';

/** Both enums carry the same values; anything else is the DTO's to refuse. */
function entityTypeOfItem(itemType: unknown): TaggableEntityType | undefined {
  return Object.values(TaggableEntityType).find((type) => type === itemType);
}

@ApiTags('Container Items')
@ApiBearerAuth()
@ApiParam({ name: 'containerId', type: String, description: 'Container ID' })
@UseGuards(JwtAuthGuard, ContainerScopeGuard)
@Controller('containers/:containerId/versions/:versionId/items')
export class ContainerItemController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    @Inject(CONTAINER_REPOSITORY) private readonly containers: IContainerRepository,
  ) {}

  @Get()
  @OptionalAuth()
  @UseGuards(VisibilityGuard)
  @RequireAccess('view', { entityType: TaggableEntityType.CONTAINER, idParam: 'containerId' })
  @ApiOperation({
    summary: 'List all items in a container version',
    description:
      'Without a token: only the published version of a container of the public catalogue ' +
      '(the course card of the public site, plan 91, 1.8-156); else 401.',
  })
  @ApiOkResponse({ type: ContainerItemResponseDto, isArray: true })
  async findAll(
    @Param('containerId') containerId: string,
    @Param('versionId') versionId: string,
    @OptionalUser() user: AuthenticatedUser | null,
  ): Promise<ContainerItemResponseDto[]> {
    if (!user) await this.assertPublishedForAnonymous(containerId, versionId);
    const result = await this.queryBus.execute<
      GetVersionItemsQuery,
      Result<VersionItemsResult, ContainerDomainError>
    >(new GetVersionItemsQuery(versionId));

    if (result.isFail) throwHttpException(result.error);
    const { items, titles, learningGoals } = result.value;
    return items.map((item) =>
      ContainerItemResponseDto.from(
        item,
        titles.get(item.itemId) ?? null,
        item.itemType === ContainerItemType.CONTAINER
          ? (learningGoals.get(item.itemId) ?? [])
          : undefined,
      ),
    );
  }

  @Post()
  @UseGuards(VisibilityGuard, PlacementGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.CONTAINER, idParam: 'containerId' })
  @PlacesMaterial(({ body }) => [{ type: entityTypeOfItem(body.itemType), id: body.itemId }])
  @ApiOperation({ summary: 'Add an item to a draft version' })
  @ApiCreatedResponse({ type: ContainerItemResponseDto })
  async addItem(
    @Param('versionId') versionId: string,
    @Body() dto: AddContainerItemRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ itemId: string }> {
    const result = await this.commandBus.execute<
      AddContainerItemCommand,
      Result<{ itemId: string }, ContainerDomainError>
    >(
      new AddContainerItemCommand(
        user.userId,
        versionId,
        dto.itemType,
        dto.itemId,
        dto.isRequired,
        dto.sectionId,
        dto.sectionLabel,
      ),
    );

    if (result.isFail) throwHttpException(result.error);
    return result.value;
  }

  @Post(':itemId/duplicate')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.CONTAINER, idParam: 'containerId' })
  @ApiOperation({
    summary: 'Duplicate a row together with the material it places',
    description:
      'Deep-copies the material the row places and places the copy by a new row right after ' +
      'the original, in the same section. An exercise is copied with both documents, title, ' +
      'instructions, atom targets and practised-by relations; a lesson with every variant, ' +
      'its media refs, cues, translations, glossary marks, text spans, and copies of the ' +
      'exercises its stages use; a module of a course with its localizations, relations and ' +
      'a draft version holding its sections and deep copies of its exercises and lessons ' +
      '(vocabulary lists and grammar rules inside it are placed again, not copied). ' +
      'Vocabulary lists and grammar rules cannot be duplicated on their own; to place the ' +
      'same material a second time, add it again instead.',
  })
  @ApiParam({ name: 'itemId', type: String, description: 'Row (container item) ID' })
  @ApiCreatedResponse({ type: DuplicatedContainerItemResponseDto })
  @ApiNotFoundResponse({ description: 'VERSION_NOT_FOUND / ITEM_NOT_FOUND' })
  @ApiUnprocessableEntityResponse({
    description: 'CANNOT_MODIFY_NON_DRAFT_VERSION / ITEM_TYPE_NOT_DUPLICABLE',
  })
  async duplicateItem(
    @Param('containerId') containerId: string,
    @Param('versionId') versionId: string,
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DuplicatedContainerItemResponseDto> {
    const result = await this.commandBus.execute<
      DuplicateContainerItemCommand,
      Result<DuplicateContainerItemResult, ContainerDomainError>
    >(new DuplicateContainerItemCommand(user.userId, containerId, versionId, itemId));

    if (result.isFail) throwHttpException(result.error);
    return result.value;
  }

  @Post(':itemId/move')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.CONTAINER, idParam: 'containerId' })
  @ApiOperation({
    summary: 'Move a row to another container',
    description:
      'Moves a block — a lesson, exercise, vocabulary list or grammar rule — to the draft of ' +
      'another container, last in the chosen section, in one transaction. The material stays ' +
      'the same; the row in the target draft is a new one. Edit rights are needed on both ' +
      'containers. Learners see the move once both containers are published.',
  })
  @ApiParam({ name: 'itemId', type: String, description: 'Row (container item) ID' })
  @ApiCreatedResponse({ type: MovedContainerItemResponseDto })
  @ApiForbiddenResponse({ description: 'INSUFFICIENT_PERMISSIONS on the target container' })
  @ApiNotFoundResponse({
    description: 'VERSION_NOT_FOUND / ITEM_NOT_FOUND / CONTAINER_NOT_FOUND / SECTION_NOT_FOUND',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'CANNOT_MODIFY_NON_DRAFT_VERSION / ITEM_TYPE_NOT_MOVABLE / MOVE_TARGET_IS_SOURCE / ' +
      'SECTION_BELONGS_TO_DIFFERENT_VERSION',
  })
  async moveItem(
    @Param('containerId') containerId: string,
    @Param('versionId') versionId: string,
    @Param('itemId') itemId: string,
    @Body() dto: MoveContainerItemRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MovedContainerItemResponseDto> {
    const result = await this.commandBus.execute<
      MoveContainerItemCommand,
      Result<MoveContainerItemResult, ContainerDomainError>
    >(
      new MoveContainerItemCommand(
        user,
        containerId,
        versionId,
        itemId,
        dto.targetContainerId,
        dto.targetSectionId ?? null,
      ),
    );

    if (result.isFail) throwHttpException(result.error);
    return result.value;
  }

  @Patch(':itemId')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.CONTAINER, idParam: 'containerId' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Update an item in a draft version' })
  @ApiNoContentResponse()
  async updateItem(
    @Param('itemId') itemId: string,
    @Body() dto: UpdateContainerItemRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const result = await this.commandBus.execute<
      UpdateContainerItemCommand,
      Result<void, ContainerDomainError>
    >(
      new UpdateContainerItemCommand(
        user.userId,
        itemId,
        dto.isRequired,
        dto.sectionId,
        dto.sectionLabel,
        dto.xpReward,
      ),
    );

    if (result.isFail) throwHttpException(result.error);
  }

  @Delete(':itemId')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.CONTAINER, idParam: 'containerId' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove an item from a draft version' })
  @ApiNoContentResponse()
  async removeItem(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const result = await this.commandBus.execute<
      RemoveContainerItemCommand,
      Result<void, ContainerDomainError>
    >(new RemoveContainerItemCommand(user.userId, itemId));

    if (result.isFail) throwHttpException(result.error);
  }

  @Put('reorder')
  @UseGuards(VisibilityGuard)
  @RequireAccess('edit', { entityType: TaggableEntityType.CONTAINER, idParam: 'containerId' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Reorder items within a draft version, optionally moving items between sections atomically',
  })
  @ApiNoContentResponse()
  async reorder(
    @Param('versionId') versionId: string,
    @Body() dto: ReorderItemsRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const sectionIdByItemId = new Map(dto.sectionMoves?.map((m) => [m.itemId, m.sectionId]) ?? []);
    const reorderItems = dto.orderedItemIds.map((id, index) => ({
      id,
      position: index,
      ...(sectionIdByItemId.has(id) ? { sectionId: sectionIdByItemId.get(id) ?? null } : {}),
    }));

    const result = await this.commandBus.execute<
      ReorderContainerItemsCommand,
      Result<void, ContainerDomainError>
    >(new ReorderContainerItemsCommand(user.userId, versionId, reorderItems));

    if (result.isFail) throwHttpException(result.error);
  }

  /** An anonymous caller reads the syllabus of the published version of an open course only. */
  private async assertPublishedForAnonymous(containerId: string, versionId: string): Promise<void> {
    const container = await this.containers.findById(containerId);
    if (!container) throwHttpException(ContainerDomainError.CONTAINER_NOT_FOUND);
    assertOpenToAnonymous(container);
    if (container.currentPublishedVersionId !== versionId) {
      throw new UnauthorizedException('Sign in to view this version');
    }
  }
}
