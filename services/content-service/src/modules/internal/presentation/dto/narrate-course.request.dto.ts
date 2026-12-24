import { IsArray, IsObject, IsOptional, IsUUID } from 'class-validator';

export class NarrateCourseRequestDto {
  /** Speaker → voice id; media-service ignores a voice it does not know and picks one itself. */
  @IsOptional()
  @IsObject()
  speakerVoices?: Record<string, string>;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  lessonIds?: string[];
}
