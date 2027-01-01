import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { CefrLevel } from '../../domain/entities/can-do-descriptor.entity.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

export class SpeechTaskTitleDto {
  @ApiProperty({ enum: ['en', 'nb', 'ru', 'uk'] })
  @IsIn(['en', 'nb', 'ru', 'uk'])
  language!: string;

  @ApiProperty({ example: 'report a fault to a client' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  text!: string;
}

export class CreateSchoolSpeechTaskDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all')
  schoolId!: string;

  @ApiProperty({ example: 'melde-feil', description: 'The task is saved as `egen.<name>`' })
  @Matches(/^[a-z0-9-]{2,70}$/)
  name!: string;

  @ApiProperty({ enum: LEVELS })
  @IsIn(LEVELS)
  level!: CefrLevel;

  @ApiProperty({ type: [SpeechTaskTitleDto], description: 'At least one; one per language' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique((t: SpeechTaskTitleDto) => t.language)
  @ValidateNested({ each: true })
  @Type(() => SpeechTaskTitleDto)
  titles!: SpeechTaskTitleDto[];

  @ApiPropertyOptional({ description: 'The task has no written half' })
  @IsOptional()
  @IsBoolean()
  spokenOnly?: boolean;
}
