import {
  BadRequestException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';

import { CreateContentRelationCommand } from '../../application/commands/create-content-relation/create-content-relation.command.js';
import { DeleteContentRelationCommand } from '../../application/commands/delete-content-relation/delete-content-relation.command.js';
import { ListRelationsBySourceQuery } from '../../application/queries/list-relations-by-source/list-relations-by-source.query.js';
import { ListRelationsByTargetQuery } from '../../application/queries/list-relations-by-target/list-relations-by-target.query.js';

import { CreateContentRelationRequestDto } from '../dto/requests/create-content-relation.request.dto.js';
import { ListContentRelationsRequestDto } from '../dto/requests/list-content-relations.request.dto.js';
import { ContentRelationResponseDto } from '../dto/responses/content-relation.response.dto.js';
import type { ContentRelationEntity } from '../../domain/entities/content-relation.entity.js';

/**
 * An edge names two materials of any owner and any kind, so there is no single right to check
 * here; before plan 101 any signed-in user could write and delete them all.
 */
function assertPlatformAdmin(user: AuthenticatedUser): void {
  if (!user.isPlatformAdmin) throw new ForbiddenException('INSUFFICIENT_PERMISSIONS');
}

@ApiTags('content-relations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('content-relations')
export class ContentRelationController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List content relations by source or by target (exactly one pair required)',
  })
  @ApiOkResponse({ type: ContentRelationResponseDto, isArray: true })
  async listRelations(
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

  @Post()
  @ApiOperation({
    summary: 'Create a content relation (platform admin; idempotent on the same edge)',
    description:
      'Authors link through the routes of the material they may edit, e.g. ' +
      '`PUT lessons/:id/exercises/:exerciseId`.',
  })
  @ApiCreatedResponse({ type: ContentRelationResponseDto })
  async createRelation(
    @Body() dto: CreateContentRelationRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ContentRelationResponseDto> {
    assertPlatformAdmin(user);
    const relation = await this.commandBus.execute<
      CreateContentRelationCommand,
      ContentRelationEntity
    >(
      new CreateContentRelationCommand(
        dto.sourceType,
        dto.sourceId,
        dto.relationKind,
        dto.targetType,
        dto.targetId,
        dto.ownerSchoolId ?? null,
        user.userId,
      ),
    );
    return ContentRelationResponseDto.fromEntity(relation);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Hard-delete a content relation (platform admin)' })
  @ApiNoContentResponse()
  async deleteRelation(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    assertPlatformAdmin(user);
    await this.commandBus.execute(new DeleteContentRelationCommand(id));
  }
}
