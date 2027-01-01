import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { isUUID } from 'class-validator';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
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
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import {
  ORGANIZATION_CLIENT,
  type IOrganizationClient,
} from '../../../../shared/access-control/domain/ports/organization-client.port.js';
import { CreateSchoolSpeechTaskCommand } from '../../application/commands/create-school-speech-task/create-school-speech-task.command.js';
import { CreateSchoolSpeechTaskDto } from '../dto/create-school-speech-task.dto.js';

const LANGUAGE = /^[a-z]{2,3}$/i;

// The speech task map (plan 103): the platform's tasks, plus a school's own for its members.
@ApiTags('Speech tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('speech-tasks')
export class SpeechTaskController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
    @Inject(ORGANIZATION_CLIENT) private readonly organizations: IOrganizationClient,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'The speech tasks by level, with sample phrases of a language',
    description: 'A language without phrases answers the same tasks with empty `phrases`.',
  })
  @ApiQuery({ name: 'language', required: true, example: 'nb' })
  @ApiQuery({ name: 'locale', required: false, example: 'uk' })
  @ApiQuery({
    name: 'schoolId',
    required: false,
    description: 'Adds the school’s own `egen.` tasks; members of the school only.',
  })
  @ApiOkResponse({ type: SpeechTaskMapResponseDto })
  @ApiForbiddenResponse({ description: 'Not a member of the named school.' })
  @ApiBadRequestResponse({ description: '`INVALID_LANGUAGE` — missing or not a language code.' })
  @ApiUnauthorizedResponse({ description: 'No valid access token.' })
  async find(
    @CurrentUser() user: AuthenticatedUser,
    @Query('language') language?: string,
    @Query('locale') locale?: string,
    @Query('schoolId') schoolId?: string,
  ): Promise<SpeechTaskMapResponseDto> {
    if (typeof language !== 'string' || !LANGUAGE.test(language)) {
      throw new BadRequestException({
        code: 'INVALID_LANGUAGE',
        message: '`language` is a two or three letter language code',
      });
    }
    const school = typeof schoolId === 'string' && schoolId !== '' ? schoolId : null;
    if (school !== null) {
      if (!isUUID(school)) {
        throw new BadRequestException({
          code: 'INVALID_SCHOOL',
          message: '`schoolId` is a uuid',
        });
      }
      const member =
        user.roles?.includes('platform_admin') ||
        (await this.organizations.getMemberRole(user.userId, school)) !== null;
      if (!member) throw new ForbiddenException('Not a member of this school');
    }
    return this.queryBus.execute<GetSpeechTasksQuery, SpeechTaskMap>(
      new GetSpeechTasksQuery(language, typeof locale === 'string' ? locale : 'en', school),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a school’s own speech task (`egen.<name>`)' })
  @ApiCreatedResponse({ schema: { properties: { key: { type: 'string' } } } })
  @ApiForbiddenResponse({ description: 'Not the owner or content admin of the school.' })
  @ApiConflictResponse({ description: '`SPEECH_TASK_EXISTS`' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateSchoolSpeechTaskDto,
  ): Promise<{ key: string }> {
    return this.commandBus.execute<CreateSchoolSpeechTaskCommand, { key: string }>(
      new CreateSchoolSpeechTaskCommand(
        user.userId,
        user.roles?.includes('platform_admin') ?? false,
        body.schoolId,
        body.name,
        body.level,
        body.titles,
        body.spokenOnly ?? false,
      ),
    );
  }
}
