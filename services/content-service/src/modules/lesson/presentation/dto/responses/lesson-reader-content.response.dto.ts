import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LessonKind } from '../../../domain/value-objects/lesson-kind.vo.js';
import type {
  LessonReaderContent,
  ReaderGlossaryEntry,
  ReaderListeningStage,
  ReaderParagraph,
  ReaderVideoCue,
  ReaderLiveInfo,
} from '../../../application/queries/get-lesson-reader-content/get-lesson-reader-content.handler.js';

export class LessonReaderContentResponseDto {
  @ApiProperty({ example: 'uuid-of-lesson' })
  lessonId: string;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description:
      'The variant chosen for this reader — what a word added from the text names as its ' +
      'source (plan 75). Null for LIVE lessons.',
  })
  variantId: string | null;

  @ApiProperty({ enum: LessonKind })
  kind: LessonKind;

  @ApiProperty({ example: 'Å bo i Norge' })
  title: string;

  @ApiPropertyOptional()
  displayTitle: string | null;

  @ApiPropertyOptional({
    description: 'Full markdown body, present for TEXT, GUIDE and DIALOGUE lessons only.',
  })
  bodyMarkdown: string | null;

  @ApiProperty({ type: [String] })
  mediaIds: string[];

  @ApiPropertyOptional({
    description:
      'Bilingual paragraphs, present for TEXT, GUIDE and DIALOGUE lessons only. On a DIALOGUE each ' +
      'also has startMs / endMs — where the line sounds in the recording, null when it is not timed ' +
      'or was timed on another recording — and words[] { start, end, vocabularyItemId }, the ' +
      "lesson's words by offsets into `target`; the items are in the glossary.",
  })
  paragraphs: ReaderParagraph[] | null;

  @ApiPropertyOptional({ description: 'Transcript cues, present for VIDEO lessons only.' })
  cues: ReaderVideoCue[] | null;

  @ApiPropertyOptional({ description: 'Listening transcript, present for AUDIO lessons only.' })
  transcript: string | null;

  @ApiPropertyOptional({
    description:
      'Staged gap-fill/comprehension exercises: the post-listening check on AUDIO ' +
      'lessons, the post-reading check on TEXT lessons. Null for VIDEO and LIVE.',
  })
  listeningStages: ReaderListeningStage[] | null;

  @ApiProperty({ description: 'Author-marked words resolved to translations, TEXT/VIDEO lessons.' })
  glossary: ReaderGlossaryEntry[];

  @ApiPropertyOptional({
    description: 'Externally-scheduled session reference, LIVE lessons only.',
  })
  live: ReaderLiveInfo | null;

  static from(content: LessonReaderContent): LessonReaderContentResponseDto {
    const dto = new LessonReaderContentResponseDto();
    dto.lessonId = content.lessonId;
    dto.variantId = content.variantId;
    dto.kind = content.kind;
    dto.title = content.title;
    dto.displayTitle = content.displayTitle;
    dto.bodyMarkdown = content.bodyMarkdown;
    dto.mediaIds = content.mediaIds;
    dto.paragraphs = content.paragraphs;
    dto.cues = content.cues;
    dto.transcript = content.transcript;
    dto.listeningStages = content.listeningStages;
    dto.glossary = content.glossary;
    dto.live = content.live;
    return dto;
  }
}
