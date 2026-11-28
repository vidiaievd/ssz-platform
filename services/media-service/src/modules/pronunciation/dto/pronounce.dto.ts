import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsUUID, IsOptional, IsString, MaxLength } from 'class-validator';

export class PronounceDto {
  @ApiProperty({ example: 'sykepleier', description: 'Word or short phrase to pronounce' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  text!: string;

  @ApiPropertyOptional({
    example: 'nb',
    description: 'BCP-47 language tag of the text. Defaults to Norwegian Bokmål.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

export class PronounceResponseDto {
  @ApiProperty({
    example: 'http://localhost:9000/ssz-public/tts/no/6f1c….mp3',
    description: 'Public URL of the mp3 clip',
  })
  url!: string;

  @ApiProperty({
    example: true,
    description: 'False when this request is what synthesized the clip',
  })
  cached!: boolean;
}

export class PronounceClipDto extends PronounceDto {
  @ApiPropertyOptional({
    example: '0f8fad5b-d9cb-469f-a165-70867728950e',
    description: 'Exercise the clip is for; stored on the asset as its entity id',
  })
  @IsOptional()
  @IsUUID()
  exerciseId?: string;
}

export class InternalPronounceClipDto extends PronounceClipDto {
  @ApiProperty({
    example: '0b2f2404-854a-4ea5-9d33-816db353983f',
    description: "Who owns the clip asset — the exercise's owner, as if they had asked themselves",
  })
  @IsUUID('all')
  ownerId!: string;

  @ApiPropertyOptional({
    example: 'nb-NO-FinnNeural',
    description:
      "A cloud voice of ai-service's to say the word alone (plan 86, step 4z.3); absent — piper. Only for a " +
      "contrast whose kernel family lists the voice in `checkedVoices`: the caller's choice, not checked here.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  voice?: string;
}

export class PronounceClipResponseDto {
  @ApiProperty({ description: 'Asset id to put in the exercise document; READY once processing ends' })
  assetId!: string;

  @ApiProperty({ example: 'no_NO-talesyntese-medium', description: 'Voice that spoke the clip (piper, or the cloud voice asked for)' })
  voice!: string;
}

export class ReferenceClipDto {
  @ApiProperty({ example: 'bønner', description: 'One word as written; spoken in a carrier sentence' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  text!: string;

  @ApiPropertyOptional({ example: 'nb', description: 'Language of the word. Defaults to Norwegian Bokmål — the only one with a lexicon.' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

export class ClipSpanDto {
  @ApiProperty({ example: 810 }) startMs!: number;
  @ApiProperty({ example: 1100 }) endMs!: number;
}

export class ReferenceClipResponseDto {
  @ApiProperty({ description: 'The `reference_clip` asset; readable by any signed-in user once READY' })
  assetId!: string;

  @ApiProperty({ example: 'nb-NO-PernilleNeural', description: 'The cloud voice that spoke it' })
  voice!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    enum: [1, 2],
    description: "The lexicon's toneme the clip was checked against; null when the word carries none",
  })
  tone!: 1 | 2 | null;

  @ApiProperty({ example: 'Nå sier jeg bønner igjen.' })
  sentence!: string;

  @ApiProperty({ type: ClipSpanDto, description: 'Where the word is in the clip' })
  word!: ClipSpanDto;

  @ApiProperty({ type: ClipSpanDto, nullable: true, description: 'Its stressed vowel; null without a toneme' })
  stressedVowel!: ClipSpanDto | null;

  @ApiProperty({ example: false, description: 'False when this request is what made the clip' })
  cached!: boolean;
}

// ─── Word references of the pronunciation trainer (plan 95, step 2) ─────────────

export class WordReferenceRequestDto {
  @ApiProperty({ example: 'nb', description: 'Language of the word; only one with a configured voice gets a clip' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  language!: string;

  @ApiProperty({ example: 'takk', description: 'One word as written in the passage; kept in lower case' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  word!: string;

  @ApiPropertyOptional({
    example: false,
    description:
      'Ask ai-service again for a word kept as rejected or refused (after a lexicon or voice change). A kept clip ' +
      'is never re-made.',
  })
  @IsOptional()
  @IsBoolean()
  retry?: boolean;
}

export class WordReferenceSoundDto {
  @ApiProperty({ example: 'k', description: 'IPA; empty where the word\'s readings differ in the sound' }) symbol!: string;
  @ApiProperty({ example: 100, description: 'ms from the start of the stored clip' }) startMs!: number;
  @ApiProperty({ example: 60 }) durationMs!: number;
}

export class WordReferenceResponseDto {
  @ApiProperty({ enum: ['ok', 'rejected', 'refused'] }) status!: string;
  @ApiProperty({ example: 'nb' }) language!: string;
  @ApiProperty({ example: 'takk', description: 'The word as kept (lower case)' }) word!: string;
  @ApiProperty({ type: String, nullable: true, example: 'nb-NO-FinnNeural' }) voice!: string | null;
  @ApiPropertyOptional({
    description: 'When ok: the platform\'s WAV asset (kind `word_reference_clip`), readable by any signed-in user once READY',
  })
  assetId?: string;
  @ApiPropertyOptional({ example: 520, description: 'When ok: length of the stored clip, silence trimmed' })
  durationMs?: number;
  @ApiPropertyOptional({ type: [Number], description: 'When ok: 100 points, |amplitude| scaled to the loudest = 1' })
  peaks?: number[];
  @ApiPropertyOptional({
    type: [WordReferenceSoundDto],
    nullable: true,
    description: 'When ok: the sounds on the clip\'s time axis; null when they could not be named',
  })
  sounds?: WordReferenceSoundDto[] | null;
  @ApiProperty({ type: Number, nullable: true, enum: [1, 2], description: "The lexicon's toneme; null = none or not known" })
  tone!: 1 | 2 | null;
  @ApiPropertyOptional({ example: 97, description: "When ok: Azure's 0–100 score of the word, heard back" })
  accuracy?: number;
  @ApiPropertyOptional({
    example: 'tone_mismatch',
    description:
      'When rejected: `not_heard`, `not_aligned`, `not_measured`, `tone_unsure`, `tone_mismatch`. When refused: ' +
      '`not_a_word`, `language_not_supported`, `not_in_lexicon`, `tone_ambiguous`',
  })
  reason?: string;
  @ApiProperty({ description: 'False when this request is what made (or re-asked) the word' }) cached!: boolean;
}
