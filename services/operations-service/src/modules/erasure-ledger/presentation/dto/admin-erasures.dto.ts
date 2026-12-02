import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ErasuresQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'overdue', 'complete'] })
  @IsOptional()
  @IsIn(['pending', 'overdue', 'complete'])
  status?: 'pending' | 'overdue' | 'complete';

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ErasureListItemDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ enum: ['pending', 'overdue', 'complete'] })
  status!: string;

  @ApiProperty()
  openedAt!: string;

  @ApiPropertyOptional({ nullable: true, type: String, description: 'The deletion itself (auth.user.deleted)' })
  deletedAt!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  completedAt!: string | null;

  @ApiProperty({ example: 11 })
  reported!: number;

  @ApiProperty({ example: 12 })
  expected!: number;

  @ApiProperty({ type: [String], example: ['media'] })
  missing!: string[];
}

export class ErasurePageDto {
  @ApiProperty({ type: [ErasureListItemDto], description: 'Open first (oldest first — the overdue lead), then complete, newest first' })
  items!: ErasureListItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty({ example: 24, description: 'OPS_ERASURE_OVERDUE_HOURS' })
  overdueHours!: number;
}

export class ErasureServiceDto {
  @ApiProperty({ example: 'learning' })
  service!: string;

  @ApiProperty()
  reported!: boolean;

  @ApiPropertyOptional({ enum: ['erased', 'nothing_to_erase'], nullable: true, type: String })
  outcome!: string | null;

  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' }, example: { enrollments: 2 } })
  counts!: Record<string, number>;

  @ApiPropertyOptional({ nullable: true, type: String })
  erasedAt!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  receivedAt!: string | null;
}

export class ErasureDetailDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ enum: ['pending', 'overdue', 'complete'] })
  status!: string;

  @ApiProperty()
  openedAt!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  deletedAt!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  completedAt!: string | null;

  @ApiProperty()
  reported!: number;

  @ApiProperty()
  expected!: number;

  @ApiProperty({ type: [ErasureServiceDto], description: 'Every service of the list in its order' })
  services!: ErasureServiceDto[];
}
