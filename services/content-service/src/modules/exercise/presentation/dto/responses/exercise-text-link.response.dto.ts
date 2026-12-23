import { ApiProperty } from '@nestjs/swagger';
import type { ExerciseTextLink } from '../../../application/queries/get-exercise-texts/get-exercise-texts.handler.js';

export class ExerciseTextLinkResponseDto {
  @ApiProperty() lessonId!: string;
  @ApiProperty({ example: 'Jobbsøknad' }) title!: string;
  @ApiProperty({ example: 'text', enum: ['text', 'video', 'audio', 'live'] }) kind!: string;

  static from(link: ExerciseTextLink): ExerciseTextLinkResponseDto {
    return Object.assign(new ExerciseTextLinkResponseDto(), link);
  }
}
