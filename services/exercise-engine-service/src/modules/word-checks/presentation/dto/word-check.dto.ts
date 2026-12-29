import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, Length, MaxLength, MinLength } from 'class-validator';

export class WordCheckRequestDto {
  @ApiProperty({ format: 'uuid', description: 'The dictionary word; its text is read by the server' })
  @IsUUID()
  vocabularyItemId!: string;

  @ApiPropertyOptional({ example: 'passe', description: 'One word of an expression (the trainer); absent — the whole entry (the card)' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  word?: string;

  @ApiProperty({
    format: 'uuid',
    description: 'The learner’s take: a `submission_recording` whose `entityId` is the `vocabularyItemId`',
  })
  @IsUUID()
  recordingAssetId!: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Whether a model explains the weak sounds — some ten times the price of the check; a card never asks for it',
  })
  @IsOptional()
  @IsBoolean()
  explain?: boolean;

  @ApiPropertyOptional({ example: 'ru', description: 'Interface language, for a learner whose school sets none' })
  @IsOptional()
  @IsString()
  @Length(2, 8)
  explanationLanguage?: string;
}

export class WordCheckResponseDto {
  @ApiProperty({ format: 'uuid' }) vocabularyItemId!: string;
  @ApiProperty({ example: 'passe på', description: 'What the take was heard against: gaps, brackets and variants off' })
  text!: string;
  @ApiProperty({ enum: ['ok', 'refused', 'failed'] }) status!: string;
  @ApiPropertyOptional({ description: 'ok: `AiFeedback`, passage 0 is `text`; scores are 0–100, how close — not a percentage' })
  feedback?: unknown;
  @ApiPropertyOptional({ description: 'ok: `{ stepMs, levels[] }`, the take’s loudness on the axis of the whole recording; null when unreadable' })
  envelope?: unknown;
  @ApiPropertyOptional({
    enum: ['language_not_supported', 'attempt_limit', 'learner_limit', 'pool_empty', 'not_available', 'no_speech'],
    description: 'refused',
  })
  reason?: string;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'attempt_limit: ms until the learner may try this word again' })
  retryAfterMs?: number | null;
  @ApiPropertyOptional({ type: String, format: 'date-time', description: 'pool_empty when known, learner_limit: when the credits renew' })
  periodEnd?: string;
  @ApiPropertyOptional({
    example: 'recording_not_ready',
    description: 'failed: `recording_not_ready` (the take is kept — send it again), another recording_*, the provider’s code, or ai_unavailable',
  })
  errorCode?: string;
}

export class WordCheckAccessResponseDto {
  @ApiProperty() available!: boolean;
  @ApiProperty({ enum: ['not_available', 'pool_empty', 'learner_limit'], nullable: true, description: 'Null when available' })
  reason!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'When the credits renew, if they are what is missing' })
  periodEnd!: string | null;
  @ApiProperty({ type: [String], example: ['nb'], description: 'Languages whose words are heard; empty when not available' })
  languages!: string[];
}

export class WordReferenceQueryDto {
  @ApiPropertyOptional({ example: 'passe', description: 'One word of an expression; absent — the entry itself' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  word?: string;
}
