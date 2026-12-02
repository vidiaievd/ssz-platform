import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class JobRunDto {
  @ApiProperty({ example: '6f1c…', description: "The run's own id (media: sweep_runs.id)" })
  runId!: string;

  @ApiProperty({ enum: ['timer', 'admin', 'operator'] })
  trigger!: string;

  @ApiPropertyOptional({ enum: ['dry_run', 'apply'], nullable: true, type: String })
  mode!: string | null;

  @ApiProperty({ example: '2026-12-03T03:00:00.000Z' })
  startedAt!: string;

  @ApiProperty({ example: '2026-12-03T03:00:04.000Z' })
  finishedAt!: string;

  @ApiProperty({ example: 4000 })
  durationMs!: number;

  @ApiProperty({ enum: ['ok', 'failed', 'skipped'] })
  outcome!: string;

  @ApiProperty({ description: 'The run changed nothing (at most one such report an hour per job)' })
  quiet!: boolean;

  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' }, example: { scanned: 120, deleted: 3 } })
  summary!: Record<string, number>;

  @ApiPropertyOptional({ nullable: true, type: String, description: 'Failure or skip reason; no stack traces' })
  error!: string | null;
}

export class JobOverviewDto {
  @ApiProperty({ example: 'media' })
  service!: string;

  @ApiProperty({ example: 'orphan_recordings' })
  job!: string;

  @ApiProperty({ example: 1440 })
  expectedEveryMinutes!: number;

  @ApiProperty({ description: 'Nothing came for three expected periods, or never' })
  silent!: boolean;

  @ApiPropertyOptional({ type: JobRunDto, nullable: true })
  lastRun!: JobRunDto | null;

  @ApiPropertyOptional({ type: JobRunDto, nullable: true })
  lastFailure!: JobRunDto | null;

  @ApiProperty({ example: 0, description: 'Failed runs in the last 7 days' })
  failures7d!: number;
}

export class JobsOverviewDto {
  @ApiProperty()
  generatedAt!: string;

  @ApiProperty({ type: [JobOverviewDto], description: 'Silent first, then those whose last run failed' })
  items!: JobOverviewDto[];
}

export class JobRunsPageDto {
  @ApiProperty()
  service!: string;

  @ApiProperty()
  job!: string;

  @ApiProperty({ type: [JobRunDto] })
  items!: JobRunDto[];

  @ApiPropertyOptional({ nullable: true, type: String })
  nextCursor!: string | null;
}

export class JobRunsQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 200, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @ApiPropertyOptional({ description: 'nextCursor of the previous page' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;
}
