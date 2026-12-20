import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import { EXPLANATION_LANGUAGES } from '@ssz/contracts';

export class UpsertExerciseInstructionRequestDto {
  @ApiPropertyOptional({
    example: 'ru',
    enum: EXPLANATION_LANGUAGES,
    description:
      "The instruction's language. Omitted: the language the exercise is written in " +
      '(`sourceLanguage`) — what an editor of a one-language course sends.',
  })
  @IsOptional()
  @IsIn(EXPLANATION_LANGUAGES)
  instructionLanguage?: string;

  @ApiProperty({ example: 'Choose the correct translation for the highlighted word.' })
  @IsString()
  @IsNotEmpty()
  instructionText!: string;

  @ApiPropertyOptional({ example: 'Look at the context of the sentence.', nullable: true })
  @IsOptional()
  @IsString()
  hintText?: string | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description: 'JSONB map of $$placeholder$$ tokens to per-language override strings.',
  })
  @IsOptional()
  @IsObject()
  textOverrides?: Record<string, unknown> | null;
}
