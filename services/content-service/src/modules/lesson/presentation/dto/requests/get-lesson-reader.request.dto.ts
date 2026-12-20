import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { GetBestVariantRequestDto } from './get-best-variant.request.dto.js';

/**
 * The reader's query: the variant is chosen as for `variants/best`, and the glossary may be
 * translated into another language — the learner's word-translation choice (plan 91, 1.8-165).
 */
export class GetLessonReaderRequestDto extends GetBestVariantRequestDto {
  @ApiPropertyOptional({
    example: 'ru',
    description:
      "Language of the glossary's translations. Defaults to studentNativeLanguage, which picks the variant.",
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  glossaryLanguage?: string;
}
