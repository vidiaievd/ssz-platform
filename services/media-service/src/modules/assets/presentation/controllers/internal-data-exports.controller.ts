import { BadRequestException, Controller, HttpCode, HttpStatus, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiHeader, ApiOperation, ApiProperty, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../../../common/guards/internal-auth.guard.js';
import {
  DATA_EXPORT_MIME_TYPE,
  DataExportArchiveService,
  type StoredDataExport,
} from '../../application/services/data-export-archive.service.js';

/** Largest archive accepted; the body parser in `main.ts` reads up to this. */
export const DATA_EXPORT_MAX_BYTES = 100 * 1024 * 1024;

export class StoreDataExportQueryDto {
  @ApiProperty({ description: 'The user the archive belongs to (its owner)', format: 'uuid' })
  @IsUUID()
  ownerId!: string;

  @ApiProperty({ description: "operations-service's export id; a repeat of the same id answers the stored archive", format: 'uuid' })
  @IsUUID()
  exportId!: string;

  @ApiProperty({ example: 'ssz-data-export-2026-12-02.zip', description: 'File name the download is saved under' })
  @IsString()
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9._-]+\.zip$/)
  filename!: string;
}

export class StoredDataExportDto {
  @ApiProperty({ format: 'uuid' })
  assetId!: string;

  @ApiProperty({ example: 48213 })
  sizeBytes!: number;

  @ApiProperty({ description: '`false` when this export had been stored before and nothing new was written' })
  created!: boolean;
}

// Service-to-service only: @Public() exempts it from the global JWT guard, InternalAuthGuard demands
// `x-internal-token`. Not routed by the gateway (no nginx location for /api/v1/internal/media).
@ApiTags('internal')
@ApiHeader({ name: 'x-internal-token', required: true, description: 'Shared service token' })
@ApiResponse({ status: 401, description: 'Missing or wrong x-internal-token' })
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/media/data-exports')
export class InternalDataExportsController {
  constructor(private readonly archives: DataExportArchiveService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Keep a learner's data archive (operations-service)",
    description:
      'Plan 96, step 15: the body is the zip itself (`Content-Type: application/zip`, up to 100 MB). Stored as an ' +
      'asset of kind `data_export` owned by the user, READY at once, private bucket; deleted after ' +
      '`DATA_EXPORT_RETENTION_DAYS` (7) by the hourly pass, or with the account. Signed links come from ' +
      '`internal/media/assets/playback` like any other file.',
  })
  @ApiConsumes(DATA_EXPORT_MIME_TYPE)
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiResponse({ status: 200, type: StoredDataExportDto })
  @ApiResponse({ status: 400, description: 'Empty body, not a zip, or a bad query argument' })
  async store(@Query() query: StoreDataExportQueryDto, @Req() req: Request): Promise<StoredDataExport> {
    const body: unknown = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new BadRequestException('EMPTY_ARCHIVE');
    }
    // "PK\x03\x04" — the local file header every zip starts with.
    if (body.readUInt32LE(0) !== 0x04034b50) throw new BadRequestException('NOT_A_ZIP');
    return this.archives.store(query.ownerId, query.exportId, query.filename, body);
  }
}
