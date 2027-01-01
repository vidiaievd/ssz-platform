import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/** The sound a session's take is judged on (plan 86, step 13.3). */
export class SentenceCheckTargetDto {
  @ApiProperty({ example: 'nb:kj', description: 'A `sound` atom of the language, scored in the context (not `nb:tone` — that is `toneme-checks`)' })
  @IsString()
  @Length(3, 40)
  atomId!: string;

  @ApiProperty({ type: [String], example: ['kjenne'], description: 'Words of the sentence carrying the sound; only they decide the verdict' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  words!: string[];

  @ApiProperty({
    enum: ['word', 'fluent'],
    description: '`word` — a word in its carrier frame (single-word thresholds); `fluent` — a line of running speech',
  })
  @IsIn(['word', 'fluent'])
  context!: 'word' | 'fluent';

  @ApiPropertyOptional({
    type: [String],
    example: ['KJ:major'],
    description: '`target.weakest.key`s the model already explained on this element; that miss is not explained again',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  explained?: string[];
}

export class SentenceCheckWordDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 50,
    description: "The learner's credits per calendar month (UTC) at the school, rehearsals included; null = no limit",
  })
  @ValidateIf((o: SentenceCheckWordDto) => o.perLearnerMonthlyCredits !== null)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(1_000_000)
  perLearnerMonthlyCredits!: number | null;
}

export class SentenceCheckRequestDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    description: "The school whose `ai.practice` pays; null — the learner's own plan",
  })
  @ValidateIf((o: SentenceCheckRequestDto) => o.schoolId !== null)
  @IsUUID()
  schoolId!: string | null;

  @ApiProperty({ example: '7c9e6679-7425-40de-944b-e07fc1f90ae7' })
  @IsUUID()
  userId!: string;

  @ApiPropertyOptional({ description: "The reading's exercise, for the ledger only; tries are not counted against it" })
  @IsOptional()
  @IsUUID()
  exerciseId?: string;

  @ApiProperty({ example: 'nb', description: 'Course language; only a language with a sound inventory (`nb`) is heard' })
  @IsString()
  @Length(2, 8)
  language!: string;

  @ApiPropertyOptional({ example: 'ru', description: 'The language the sounds are explained in; English when absent' })
  @IsOptional()
  @IsString()
  @Length(2, 8)
  explanationLanguage?: string;

  @ApiProperty({ example: 'Jeg gleder meg til kveld.', description: 'The sentence as written, markdown signs off' })
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  sentence!: string;

  @ApiProperty({ description: "The learner's recording (media id); its `speech` variant is heard" })
  @IsUUID()
  recordingAssetId!: string;

  @ApiPropertyOptional({
    type: SentenceCheckTargetDto,
    description: "A pronunciation session's take: the sound to judge it on. Absent — a drill take, remarks only",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SentenceCheckTargetDto)
  target?: SentenceCheckTargetDto;

  @ApiPropertyOptional({
    description:
      "A pronunciation session's take (plan 86, step 14.1): the session's attempt id. Paid from surface " +
      "`pronunciation_session` and counted against the session's takes instead of the sentence's daily tries",
  })
  @IsOptional()
  @IsUUID()
  sessionId?: string;

  @ApiPropertyOptional({
    default: true,
    description:
      'Whether weak sounds are explained by the model (`pronunciation_explain`). `false` — measured only, the ' +
      "remarks keep the inventory's notes and `target.explained` is false (a session's diagnostic, plan 86 step 14.2)",
  })
  @IsOptional()
  @IsBoolean()
  explain?: boolean;

  @ApiPropertyOptional({
    description:
      "A drill take's attempt id (plan 91, W9): a miss of a word the model already explained on this attempt gets the " +
      "base's line, not a second paid explanation. Absent — every weak sound is explained",
  })
  @IsOptional()
  @IsUUID()
  explainMemoryId?: string;

  @ApiPropertyOptional({
    type: SentenceCheckWordDto,
    description:
      "A dictionary word's take (plan 106): paid from surface `word_check` and counted against the learner's monthly " +
      'credits at the school (`learner_limit`). Absent — not a word',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SentenceCheckWordDto)
  wordCheck?: SentenceCheckWordDto;
}

export class TargetSoundDto {
  @ApiProperty({ example: 'kjenne' }) word!: string;
  @ApiProperty({ type: [String], example: ['KJ'], description: 'NoFAbet; two when the readings differ in the symbol' })
  symbols!: string[];
  @ApiProperty({ type: String, nullable: true, example: 'ç' }) ipa!: string | null;
  @ApiProperty({ example: 12, description: "Azure's 0–100 score of the sound" }) accuracy!: number;
  @ApiProperty({ example: 53, description: "Natives' 10th percentile in the context; at or above it passes" }) threshold!: number;
  @ApiProperty({ enum: ['minor', 'major'], nullable: true, description: 'Null when it passed' }) severity!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'KJ:major', description: 'The kind of miss, for `target.explained` of the next take; null when passed' })
  key!: string | null;
}

export class SentenceCheckTargetVerdictDto {
  @ApiProperty({ example: 'nb:kj' }) atomId!: string;
  @ApiProperty({ description: 'False — the take does not count for or against the sound (word left out, sounds not named, no scores)' })
  measured!: boolean;
  @ApiPropertyOptional({
    enum: ['no_sounds', 'word_not_heard', 'not_aligned', 'family_not_heard'],
    description: 'When not measured',
  })
  reason?: string;
  @ApiProperty({ description: 'Every scored sound of the family in the target words at or above its threshold' }) passed!: boolean;
  @ApiProperty({ type: TargetSoundDto, nullable: true, description: 'The sound furthest under (or least over) its threshold; null when not measured' })
  weakest!: TargetSoundDto | null;
  @ApiProperty({ description: "Whether this take's feedback carries the model's explanation of the target's miss" }) explained!: boolean;
}

export class SentenceCheckResponseDto {
  @ApiProperty({ enum: ['ok', 'refused', 'failed'] }) status!: string;
  @ApiPropertyOptional({ description: 'When ok: `AiFeedback` (`packages/contracts`), passage 0 is the sentence' })
  feedback?: unknown;
  @ApiPropertyOptional({ type: SentenceCheckTargetVerdictDto, description: 'When ok and a target was asked for (plan 86, step 13.3)' })
  target?: SentenceCheckTargetVerdictDto;
  @ApiPropertyOptional({
    enum: [
      'language_not_supported',
      'attempt_limit',
      'session_limit',
      'learner_limit',
      'pool_empty',
      'not_available',
      'no_speech',
      'target_not_scored',
      'target_not_in_sentence',
    ],
    description: 'When refused',
  })
  reason?: string;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'On `attempt_limit`: ms until the learner may try this sentence again' })
  retryAfterMs?: number | null;
  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description: "On `pool_empty`, when known, and on `learner_limit`: when the allowance renews (plan 96, step 5)",
  })
  periodEnd?: string;
  @ApiPropertyOptional({ example: 'recording_inaudible', description: 'When failed' }) errorCode?: string;
  @ApiPropertyOptional({ type: [String], description: 'Ledger rows of the calls made' }) aiCallIds?: string[];
}
