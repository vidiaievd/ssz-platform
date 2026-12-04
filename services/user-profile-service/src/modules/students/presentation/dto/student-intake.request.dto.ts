import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  DAILY_GOAL_OPTIONS,
  INTAKE_LEVELS,
  LEARNER_GOALS,
  LEARNER_INTERESTS,
} from '@ssz/contracts';

// Shape only — the questionnaire's rules (goal ↔ exam / field, levels, limits) are checked by
// `checkStudentIntake` in the domain and answered 422 with their own codes.

export class StudentIntakeLanguageRequestDto {
  @ApiProperty({ description: 'Studied language, ISO 639-1', example: 'nb' })
  @IsString()
  @MaxLength(3)
  code!: string;

  @ApiProperty({
    description: 'Self-assessed level; null = «I don\'t know»',
    enum: INTAKE_LEVELS,
    nullable: true,
    example: 'A2',
    type: String,
  })
  @IsOptional()
  @IsString()
  level!: string | null;

  @ApiProperty({ enum: LEARNER_GOALS, example: 'exam' })
  @IsString()
  goal!: string;

  @ApiPropertyOptional({
    description:
      'Exam of the language (`exam`, see `examsFor` in @ssz/contracts) or work field (`work`); none for other goals',
    nullable: true,
    example: 'norskproven_b1_b2',
    type: String,
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  goalDetail?: string | null;

  @ApiPropertyOptional({
    description: 'Text of an `other` exam or field (≤ 60)',
    nullable: true,
    type: String,
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  goalNote?: string | null;

  @ApiPropertyOptional({
    description: 'Deadline `YYYY-MM-DD`; null = no deadline or later',
    nullable: true,
    example: '2027-05-18',
    type: String,
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  deadline?: string | null;
}

export class StudentIntakeRequestDto {
  @ApiProperty({ description: 'How to address the learner', example: 'Olena' })
  @IsString()
  @MaxLength(100)
  displayName!: string;

  @ApiProperty({ enum: ['uk', 'ru', 'nb', 'en'], example: 'uk' })
  @IsString()
  uiLocale!: string;

  @ApiProperty({ description: 'Language AI explains in, ISO 639-1', example: 'uk' })
  @IsString()
  @MaxLength(3)
  explanationLanguage!: string;

  @ApiProperty({ description: 'Native language, ISO 639-1', example: 'uk' })
  @IsString()
  @MaxLength(3)
  nativeLanguage!: string;

  @ApiProperty({
    description: 'Studied languages — the whole set, replaces the saved one',
    type: [StudentIntakeLanguageRequestDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => StudentIntakeLanguageRequestDto)
  languages!: StudentIntakeLanguageRequestDto[];

  @ApiPropertyOptional({
    description: 'Languages without a course yet («let me know when it appears»)',
    type: [String],
    example: ['de'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  languagesOfInterest?: string[];

  @ApiPropertyOptional({
    description: 'Up to 5 topics together with `interestNote`',
    enum: LEARNER_INTERESTS,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LEARNER_INTERESTS.length)
  @IsString({ each: true })
  interests?: string[];

  @ApiPropertyOptional({ description: 'The learner\'s own topic (≤ 40)', nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  interestNote?: string | null;

  @ApiProperty({
    description: `Minutes a day; the clients offer ${DAILY_GOAL_OPTIONS.join(' / ')}, any 1–240 is kept`,
    example: 10,
  })
  @IsInt()
  dailyGoalMin!: number;
}
