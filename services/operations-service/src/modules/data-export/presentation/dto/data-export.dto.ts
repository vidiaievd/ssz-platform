import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DataExportDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: ['pending', 'collecting', 'ready', 'failed', 'expired'], example: 'ready' })
  status!: string;

  @ApiProperty({ example: '2026-12-02T10:00:00.000Z' })
  requestedAt!: string;

  @ApiPropertyOptional({ nullable: true, type: String, example: '2026-12-02T10:00:12.000Z' })
  finishedAt!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    example: '2026-12-09T10:00:12.000Z',
    description: 'When the archive and its file links stop working (7 days after it was made)',
  })
  expiresAt!: string | null;

  @ApiPropertyOptional({ nullable: true, type: Number, example: 48213 })
  sizeBytes!: number | null;

  @ApiProperty({ example: 3, description: 'Recordings and uploads the archive links' })
  filesCount!: number;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    enum: ['sections_missing', 'archive_not_stored', 'interrupted'],
    description: 'Why a failed request failed; the learner may ask again at once',
  })
  failureReason!: string | null;
}

export class MyDataExportDto {
  @ApiPropertyOptional({ type: DataExportDto, nullable: true, description: 'The newest request; null before the first' })
  latest!: DataExportDto | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    example: '2027-01-01T10:00:00.000Z',
    description: 'When a new request is allowed; null = now',
  })
  nextAllowedAt!: string | null;
}

export class SignedLinkDto {
  @ApiProperty({ description: 'Pre-signed storage URL, valid for one hour' })
  url!: string;

  @ApiProperty({ example: '2026-12-02T11:00:00.000Z' })
  expiresAt!: string;
}

export class ExportRateLimitedDto {
  @ApiProperty({ example: 429 })
  statusCode!: number;

  @ApiProperty({ example: 'EXPORT_RATE_LIMITED' })
  code!: string;

  @ApiProperty({ example: '2027-01-01T10:00:00.000Z' })
  nextAllowedAt!: string;
}
