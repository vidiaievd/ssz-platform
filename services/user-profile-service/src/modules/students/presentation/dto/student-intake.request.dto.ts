import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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

export class StudentIntakeGoalRequestDto {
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

  @ApiPropertyOptional({ description: 'Text of an `other` exam or field (≤ 60)', nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  goalNote?: string | null;
}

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

  @ApiPropertyOptional({
    description: 'Goals in the learner\'s order — the first is the main one, none twice (plan 91, П-22)',
    type: [StudentIntakeGoalRequestDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LEARNER_GOALS.length)
  @ValidateNested({ each: true })
  @Type(() => StudentIntakeGoalRequestDto)
  goals?: StudentIntakeGoalRequestDto[];

  @ApiPropertyOptional({
    enum: LEARNER_GOALS,
    deprecated: true,
    description: 'One goal — the form of clients before `goals`; read only when `goals` is absent',
  })
  @IsOptional()
  @IsString()
  goal?: string;

  @ApiPropertyOptional({ deprecated: true, nullable: true, type: String, description: 'With `goal` only' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  goalDetail?: string | null;

  @ApiPropertyOptional({ deprecated: true, nullable: true, type: String, description: 'With `goal` only' })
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
    description:
      'Main topics — up to 3 together with a main `interestNote` (plan 91, П-22б). Without `extraInterests` ' +
      '(clients before П-22б) the list is read in the order chosen: the first three are main, the rest extra',
    enum: LEARNER_INTERESTS,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LEARNER_INTERESTS.length)
  @IsString({ each: true })
  interests?: string[];

  @ApiPropertyOptional({ description: 'Extra topics, no limit of their own', enum: LEARNER_INTERESTS, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LEARNER_INTERESTS.length)
  @IsString({ each: true })
  extraInterests?: string[];

  @ApiPropertyOptional({ description: 'The learner\'s own topic (≤ 40)', nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  interestNote?: string | null;

  @ApiPropertyOptional({ description: 'The own topic is an extra one (default false — a main one)', example: false })
  @IsOptional()
  @IsBoolean()
  interestNoteExtra?: boolean;

  @ApiProperty({
    description: `Minutes a day; the clients offer ${DAILY_GOAL_OPTIONS.join(' / ')}, any 1–240 is kept`,
    example: 10,
  })
  @IsInt()
  dailyGoalMin!: number;
}
