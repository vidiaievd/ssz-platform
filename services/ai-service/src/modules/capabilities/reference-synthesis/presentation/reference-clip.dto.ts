import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import type { ReferenceClipOutcome } from '../domain/reference-clip.js';
import type { WordClipOutcome } from '../domain/word-clip.js';

export class ReferenceClipRequestDto {
  @ApiProperty({ example: 'nb', description: 'Course language; only `nb` has a carrier sentence and a lexicon' })
  @IsString()
  @Length(2, 8)
  language!: string;

  @ApiProperty({ example: 'bønner', description: 'One word as written' })
  @IsString()
  @MaxLength(64)
  word!: string;
}

export class ClipSpanDto {
  @ApiProperty({ example: 820 }) startMs!: number;
  @ApiProperty({ example: 1290 }) endMs!: number;
}

export class TonemeMeasureDto {
  @ApiProperty({ example: 3.4, description: "Stressed vowel's onset, semitones from the clip's median F0" })
  onset!: number;
  @ApiProperty({ example: 0.1, description: "Post-tonic vowel's level, semitones from the same median" }) post!: number;
  @ApiProperty({ example: 3.3, description: '`onset − post`; > 2.5 toneme 2, < 1.5 toneme 1, between — unsure' })
  score!: number;
  @ApiProperty({ type: Number, nullable: true, enum: [1, 2], description: 'Null between the bounds' }) tone!:
    1 | 2 | null;
}

export class ReferenceTryDto {
  @ApiProperty({ example: 'nb-NO-PernilleNeural' }) voice!: string;
  @ApiProperty({ enum: ['kept', 'not_heard', 'not_aligned', 'not_measured', 'tone_unsure', 'tone_mismatch'] })
  outcome!: string;
  @ApiProperty({ type: Number, nullable: true, example: 97, description: "Azure's 0–100 score of the word" })
  accuracy!: number | null;
  @ApiProperty({ type: TonemeMeasureDto, nullable: true }) measure!: TonemeMeasureDto | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 7.2,
    description:
      "The voice's range in the carrier around the word: p90 − p10 of its voiced F0, semitones (plan 88, " +
      'step 9.5). Reference only — no clip is kept or refused by it; null when not measured',
  })
  frameRange!: number | null;
}

export class ReferenceClipDto {
  @ApiProperty({ format: 'byte', description: 'WAV, PCM 16-bit, 16 kHz, mono, base64' }) wav!: string;
  @ApiProperty({ example: 2250 }) audioMs!: number;
  @ApiProperty({ example: 'nb-NO-PernilleNeural' }) voice!: string;
  @ApiProperty({ example: 'Nå sier jeg bønner igjen.' }) sentence!: string;
  @ApiProperty({ type: ClipSpanDto, description: 'The word in the clip' }) word!: ClipSpanDto;
  @ApiProperty({
    type: ClipSpanDto,
    nullable: true,
    description: 'Its stressed vowel; null when the word carries no toneme',
  })
  stressedVowel!: ClipSpanDto | null;
}

export class ReferenceClipResponseDto {
  @ApiProperty({ enum: ['ok', 'rejected', 'refused', 'failed'] }) status!: string;
  @ApiPropertyOptional({ type: ReferenceClipDto, description: 'When ok' }) clip?: ReferenceClipDto;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    enum: [1, 2],
    description: "The lexicon's toneme of the word, when ok or rejected; null = it carries none",
  })
  tone?: 1 | 2 | null;
  @ApiPropertyOptional({
    enum: ['not_a_word', 'language_not_supported', 'not_in_lexicon', 'tone_ambiguous', 'not_available'],
    description: 'When refused',
  })
  reason?: string;
  @ApiPropertyOptional({ example: 'pitch_unavailable', description: 'When failed' }) errorCode?: string;
  @ApiPropertyOptional({ type: [ReferenceTryDto], description: 'Every voice tried, in order' })
  tries?: ReferenceTryDto[];
  @ApiPropertyOptional({ type: [String], description: 'Ledger rows of the calls made' }) aiCallIds?: string[];
}

/** The outcome as JSON: the clip's audio as base64. */
export function toResponse(outcome: ReferenceClipOutcome): ReferenceClipResponseDto {
  if (outcome.status !== 'ok') return outcome;
  const { audio, ...clip } = outcome.clip;
  return { ...outcome, clip: { ...clip, wav: Buffer.from(audio).toString('base64') } };
}

export class ReferenceWordsCheckRequestDto {
  @ApiProperty({ example: 'nb', description: 'Course language' })
  @IsString()
  @Length(2, 8)
  language!: string;

  @ApiProperty({ type: [String], example: ['kjenne', 'sola'], description: 'Words as written, up to 500' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  words!: string[];
}

export class ReferenceWordCheckDto {
  @ApiProperty({ example: 'sola', description: 'The word as the caller wrote it' }) word!: string;
  @ApiProperty({ enum: ['ok', 'refused'] }) status!: 'ok' | 'refused';
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    enum: [1, 2],
    description: "`ok`: the lexicon's toneme the clip would be checked against; null when the word carries none",
  })
  tone?: 1 | 2 | null;
  @ApiPropertyOptional({
    enum: ['not_a_word', 'language_not_supported', 'not_in_lexicon', 'tone_ambiguous'],
    description: '`refused`: why no clip can be made',
  })
  reason?: string;
}

export class ReferenceWordsCheckResponseDto {
  @ApiProperty({ type: [ReferenceWordCheckDto], description: 'One per word asked, in order' })
  words!: ReferenceWordCheckDto[];
}

export class WordClipRequestDto {
  @ApiProperty({ example: 'nb', description: 'Course language' })
  @IsString()
  @Length(2, 8)
  language!: string;

  @ApiProperty({ example: 'kjære', description: 'One word as written; spoken alone' })
  @IsString()
  @MaxLength(64)
  word!: string;

  @ApiProperty({ example: 'nb-NO-FinnNeural', description: "One of the bound synthesis model's voices for the language" })
  @IsString()
  @MaxLength(64)
  voice!: string;

  @ApiPropertyOptional({
    example: true,
    description:
      "Keep the clip only when its stressed vowel's F0 says the lexicon's toneme (plan 95 Q4, the pronunciation " +
      'trainer). Words not in the lexicon or with a toneme only the meaning decides are refused before synthesis. ' +
      'Off by default (the `minimal_pairs` clips).',
  })
  @IsOptional()
  @IsBoolean()
  checkTone?: boolean;
}

export class WordClipSoundDto {
  @ApiProperty({ example: 'ç', description: 'IPA of the sound; empty where the readings differ in it' }) symbol!: string;
  @ApiProperty({ example: 120, description: 'ms from the start of the WAV as synthesized (before any trim)' })
  startMs!: number;
  @ApiProperty({ example: 90 }) durationMs!: number;
  @ApiPropertyOptional({ example: 0, description: 'The syllable of the word the sound is in, 0-based (plan 91, Ф4)' })
  syllable?: number;
  @ApiPropertyOptional({ example: 'nb:kj', description: "The sound's card, when the sound is of a family" })
  atomRef?: string;
}

export class WordClipDto {
  @ApiProperty({ format: 'byte', description: 'WAV, PCM 16-bit, 16 kHz, mono, base64' }) wav!: string;
  @ApiProperty({ example: 640 }) audioMs!: number;
  @ApiProperty({ example: 'nb-NO-FinnNeural' }) voice!: string;
  @ApiProperty({ example: 98, description: "Azure's 0–100 score of the word, heard back" }) accuracy!: number;
  @ApiProperty({
    type: [WordClipSoundDto],
    nullable: true,
    description: "The clip's sounds, timed by Azure and named by the lexicon; null when they could not be named",
  })
  sounds!: WordClipSoundDto[] | null;
  @ApiProperty({ type: Number, nullable: true, enum: [1, 2], description: "The lexicon's toneme; null = none or unread" })
  tone!: 1 | 2 | null;
  @ApiProperty({ type: TonemeMeasureDto, nullable: true, description: 'The F0 measure, when the toneme was checked' })
  measure!: TonemeMeasureDto | null;
}

export class WordClipResponseDto {
  @ApiProperty({ enum: ['ok', 'rejected', 'refused', 'failed'] }) status!: string;
  @ApiPropertyOptional({ type: WordClipDto, description: 'When ok' }) clip?: WordClipDto;
  @ApiPropertyOptional({ example: 'nb-NO-FinnNeural', description: 'When rejected: the voice heard back' }) voice?: string;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'When rejected: the score of the word, null when Azure did not hear it',
  })
  accuracy?: number | null;
  @ApiPropertyOptional({
    enum: [
      'not_a_word',
      'not_available',
      'language_not_supported',
      'not_in_lexicon',
      'tone_ambiguous',
      'not_heard',
      'not_aligned',
      'not_measured',
      'tone_unsure',
      'tone_mismatch',
    ],
    description:
      'When refused: `not_a_word`, `not_available`; with `checkTone` also `language_not_supported`, ' +
      '`not_in_lexicon`, `tone_ambiguous`. When rejected: `not_heard`; with `checkTone` also `not_aligned`, ' +
      '`not_measured`, `tone_unsure`, `tone_mismatch`',
  })
  reason?: string;
  @ApiPropertyOptional({ type: Number, nullable: true, enum: [1, 2], description: "When rejected: the lexicon's toneme" })
  tone?: 1 | 2 | null;
  @ApiPropertyOptional({ type: TonemeMeasureDto, nullable: true, description: 'When rejected after an F0 measure' })
  measure?: TonemeMeasureDto | null;
  @ApiPropertyOptional({ example: 'provider_timeout', description: 'When failed' }) errorCode?: string;
  @ApiPropertyOptional({ type: [String], description: 'Ledger rows of the calls made' }) aiCallIds?: string[];
}

/** The word clip as JSON: its audio as base64. */
export function toWordClipResponse(outcome: WordClipOutcome): WordClipResponseDto {
  if (outcome.status !== 'ok') return outcome;
  const { audio, ...clip } = outcome.clip;
  return { ...outcome, clip: { ...clip, wav: Buffer.from(audio).toString('base64') } };
}
