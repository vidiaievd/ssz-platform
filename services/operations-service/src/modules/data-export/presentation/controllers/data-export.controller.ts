import {
  ConflictException,
  Controller,
  Get,
  GoneException,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import { RequestDataExportCommand, type RequestDataExportResult } from '../../application/commands/request-data-export.command.js';
import type { DataExportView } from '../../application/dto/data-export.view.js';
import type { SignedLink } from '../../application/ports/archive-store.port.js';
import { GetMyDataExportQuery, type MyDataExport } from '../../application/queries/get-my-data-export.query.js';
import {
  SignDataExportLinkQuery,
  type SignDataExportLinkResult,
} from '../../application/queries/sign-data-export-link.query.js';
import { DataExportDto, ExportRateLimitedDto, MyDataExportDto, SignedLinkDto } from '../dto/data-export.dto.js';

/**
 * «Download my data» (plan 96, step 15; GDPR art. 15 / 20). Any signed-in user, about themselves only.
 * Gateway: `location /api/v1/me/data-export` (longer than content-service's `/api/v1/me`).
 */
@ApiTags('Data export')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'No or invalid token' })
@Controller('me/data-export')
export class DataExportController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Ask for an archive of my data',
    description:
      'Opens a request; the archive is collected in the background (seconds to a minute) and a letter goes out when it ' +
      'is ready. At most once per 30 days counted from the last request that did not fail — a running one included.',
  })
  @ApiResponse({ status: 202, type: DataExportDto })
  @ApiResponse({ status: 429, type: ExportRateLimitedDto, description: 'EXPORT_RATE_LIMITED { nextAllowedAt }' })
  async request(@CurrentUser() user: AuthenticatedUser): Promise<DataExportView> {
    const result: RequestDataExportResult = await this.commandBus.execute(new RequestDataExportCommand(user.userId));
    if (result.isFail) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: result.error.code,
          message: result.error.code,
          nextAllowedAt: result.error.nextAllowedAt,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return result.value;
  }

  @Get()
  @ApiOperation({ summary: 'My latest request and when I may ask again' })
  @ApiResponse({ status: 200, type: MyDataExportDto })
  async mine(@CurrentUser() user: AuthenticatedUser): Promise<MyDataExport> {
    return this.queryBus.execute(new GetMyDataExportQuery(user.userId));
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'A one-hour link to the archive', description: 'Signed anew on every call while the archive lives.' })
  @ApiResponse({ status: 200, type: SignedLinkDto })
  @ApiResponse({ status: 404, description: 'No such request of mine' })
  @ApiResponse({ status: 409, description: 'EXPORT_NOT_READY — still collecting, or failed' })
  @ApiResponse({ status: 410, description: 'EXPORT_EXPIRED' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SignedLink> {
    return this.sign(new SignDataExportLinkQuery(user.userId, id, null));
  }

  @Get(':id/files/:assetId')
  @ApiOperation({
    summary: 'A one-hour link to a file the archive lists',
    description:
      'What the links in `files.json` lead to (through the web app). Only files of that archive, only while it lives.',
  })
  @ApiResponse({ status: 200, type: SignedLinkDto })
  @ApiResponse({ status: 404, description: 'No such request of mine, or a file the archive does not list' })
  @ApiResponse({ status: 409, description: 'EXPORT_NOT_READY' })
  @ApiResponse({ status: 410, description: 'EXPORT_EXPIRED, or FILE_GONE (deleted since)' })
  async file(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ): Promise<SignedLink> {
    return this.sign(new SignDataExportLinkQuery(user.userId, id, assetId));
  }

  private async sign(query: SignDataExportLinkQuery): Promise<SignedLink> {
    const result: SignDataExportLinkResult = await this.queryBus.execute(query);
    if (result.isOk) return result.value;
    switch (result.error) {
      case 'NOT_FOUND':
        throw new NotFoundException('EXPORT_NOT_FOUND');
      case 'NOT_READY':
        throw new ConflictException('EXPORT_NOT_READY');
      case 'EXPIRED':
        throw new GoneException('EXPORT_EXPIRED');
      case 'FILE_GONE':
        throw new GoneException('FILE_GONE');
    }
  }
}
