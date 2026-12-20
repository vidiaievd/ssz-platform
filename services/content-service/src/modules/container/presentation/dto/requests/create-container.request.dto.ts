import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ContainerType } from '../../../domain/value-objects/container-type.vo.js';
import { DifficultyLevel } from '../../../domain/value-objects/difficulty-level.vo.js';
import { Visibility } from '../../../domain/value-objects/visibility.vo.js';
import { AccessTier } from '../../../domain/value-objects/access-tier.vo.js';
import { LevelSystem } from '../../../domain/value-objects/level-system.vo.js';
import { TARGET_LANGUAGES } from '../../../domain/value-objects/target-language.vo.js';
import { DEFAULT_EXPLANATION_LANGUAGE, EXPLANATION_LANGUAGES } from '@ssz/contracts';

export class CreateContainerRequestDto {
  @ApiProperty({ example: 'course', enum: ContainerType })
  @IsEnum(ContainerType)
  containerType: ContainerType;

  @ApiProperty({ example: 'nb', enum: TARGET_LANGUAGES })
  @IsIn(TARGET_LANGUAGES)
  targetLanguage: string;

  @ApiPropertyOptional({
    example: 'uk',
    enum: EXPLANATION_LANGUAGES,
    description:
      'The language the course is explained in — instructions, explanations, word translations ' +
      '(not the one it teaches). Required on a course; a module or a collection without one takes ' +
      `'${DEFAULT_EXPLANATION_LANGUAGE}' — pass the course's when creating a module inside it.`,
  })
  @IsOptional()
  @IsIn(EXPLANATION_LANGUAGES)
  baseLanguage?: string;

  @ApiProperty({ example: 'A1', enum: DifficultyLevel })
  @IsEnum(DifficultyLevel)
  difficultyLevel: DifficultyLevel;

  @ApiProperty({ example: 'Norwegian for Beginners' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiPropertyOptional({ example: 'A comprehensive course for absolute beginners.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ example: 'uuid-of-cover-image' })
  @IsOptional()
  @IsUUID()
  coverImageMediaId?: string;

  @ApiPropertyOptional({ example: 'uuid-of-owner-school' })
  @IsOptional()
  @IsUUID()
  ownerSchoolId?: string;

  @ApiProperty({ example: 'public', enum: Visibility })
  @IsEnum(Visibility)
  visibility: Visibility;

  @ApiProperty({ example: 'public_free', enum: AccessTier })
  @IsEnum(AccessTier)
  accessTier: AccessTier;

  @ApiPropertyOptional({
    example: 'cefr',
    enum: LevelSystem,
    description:
      'Drives create-time level-section scaffolding on a COURSE container. Defaults to CEFR.',
  })
  @IsOptional()
  @IsEnum(LevelSystem)
  levelSystem?: LevelSystem;
}
