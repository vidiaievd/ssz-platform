import { ApiProperty } from '@nestjs/swagger';
import type {
  SpeechTaskEntry,
  SpeechTaskMap,
} from '../../application/queries/get-speech-tasks/get-speech-tasks.handler.js';

export class SpeechTaskDto implements SpeechTaskEntry {
  @ApiProperty({ example: 'forstaa.bekrefte', description: 'Never changes' })
  key!: string;

  @ApiProperty({ example: 'forstaa', description: 'One ladder across the levels' })
  line!: string;

  @ApiProperty({ example: 'B1' })
  level!: string;

  @ApiProperty({ example: 'confirm a shared understanding' })
  title!: string;

  @ApiProperty({ description: 'The task has no written half' })
  spokenOnly!: boolean;

  @ApiProperty({ type: String, nullable: true, example: 'L 18; C 41' })
  source!: string | null;

  @ApiProperty({ type: [String], description: 'Sample phrases, never an answer key' })
  phrases!: string[];
}

export class SpeechTaskMapResponseDto implements SpeechTaskMap {
  @ApiProperty({ example: 'nb' })
  language!: string;

  @ApiProperty({ example: 'uk', description: 'The asked locale; a missing title comes in `en`' })
  locale!: string;

  @ApiProperty({ type: [SpeechTaskDto] })
  tasks!: SpeechTaskDto[];
}
