import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class TrainerWordDto {
  @ApiProperty({ example: 'p1', description: 'The prompt (passage) the word is in' }) itemId!: string;
  @ApiProperty({ example: 'takk', description: 'Lower case, as the review names it' }) word!: string;
  @ApiProperty({ type: [Number], example: [0], description: 'Its places among the passage words, 0-based' })
  positions!: number[];
  @ApiProperty({ description: 'The last machine review of this exercise found it unclear or remarked its sound' })
  weak!: boolean;
}

export class TrainerWeakFromDto {
  @ApiProperty({ format: 'uuid' }) attemptId!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) reviewedAt!: Date | null;
}

export class TrainerWordsResponseDto {
  @ApiProperty({ format: 'uuid' }) attemptId!: string;
  @ApiProperty({ example: 'nb' }) language!: string;
  @ApiProperty({
    type: [TrainerWordDto],
    description: 'Every distinct passage word but function words (unless weak); weak first, then in order (Q1, Q2)',
  })
  words!: TrainerWordDto[];
  @ApiProperty({ type: TrainerWeakFromDto, nullable: true, description: 'The review the weak words come from' })
  weakFrom!: TrainerWeakFromDto | null;
}

export class TrainerReferenceQueryDto {
  @ApiProperty({ example: 'p1', description: 'The prompt the word is in' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  itemId!: string;
}

export class TrainerReferenceSoundDto {
  @ApiProperty({ example: 'k', description: 'IPA; empty where the readings differ' }) symbol!: string;
  @ApiProperty({ example: 100, description: 'ms from the start of the clip' }) startMs!: number;
  @ApiProperty({ example: 60 }) durationMs!: number;
}

export class TrainerReferenceResponseDto {
  @ApiProperty({ enum: ['ok', 'none'] }) status!: string;
  @ApiProperty({ example: 'takk' }) word!: string;
  @ApiPropertyOptional({ example: 'nb-NO-FinnNeural' }) voice?: string;
  @ApiPropertyOptional({ description: 'When ok: a signed link to the WAV, silence trimmed' }) clipUrl?: string;
  @ApiPropertyOptional({ format: 'date-time', description: 'When the link dies' }) expiresAt?: string;
  @ApiPropertyOptional({ example: 520 }) durationMs?: number;
  @ApiPropertyOptional({ type: [Number], description: '100 points over the clip, loudest = 1' }) peaks?: number[];
  @ApiPropertyOptional({ type: [TrainerReferenceSoundDto], nullable: true, description: 'On the clip\'s time axis' })
  sounds?: TrainerReferenceSoundDto[] | null;
  @ApiProperty({ type: Number, nullable: true, enum: [1, 2], description: "The lexicon's toneme" }) tone!: 1 | 2 | null;
  @ApiPropertyOptional({
    example: 'tone_mismatch',
    description:
      'When none: `tone_mismatch`, `tone_unsure`, `not_measured`, `not_aligned`, `not_heard` (synthesized, not kept) or ' +
      '`not_in_lexicon`, `tone_ambiguous`, `not_a_word`, `language_not_supported` (nothing to synthesize)',
  })
  reason?: string;
}
