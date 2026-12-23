import { ApiProperty } from '@nestjs/swagger';
import type { LessonExerciseLink } from '../../../application/queries/get-lesson-exercises/get-lesson-exercises.handler.js';

export class LessonExerciseLinkResponseDto {
  @ApiProperty() exerciseId!: string;
  @ApiProperty({ nullable: true, type: String }) title!: string | null;
  @ApiProperty({ example: 'short_answer' }) templateCode!: string;
  @ApiProperty({ example: 'B1' }) difficultyLevel!: string;

  static from(link: LessonExerciseLink): LessonExerciseLinkResponseDto {
    return Object.assign(new LessonExerciseLinkResponseDto(), link);
  }
}
