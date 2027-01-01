import { ApiProperty } from '@nestjs/swagger';
import type {
  SpeechTaskSummary,
  SpeechTaskSummaryEntry,
} from '../../../application/queries/get-speech-task-summary/get-speech-task-summary.handler.js';
import type { AtomCoverageVersionScope } from '../../../application/queries/get-atom-coverage/get-atom-coverage.query.js';

export class SpeechTaskSummaryEntryDto implements SpeechTaskSummaryEntry {
  @ApiProperty({ example: 'forstaa.bekrefte' })
  taskKey!: string;

  @ApiProperty({ type: String, nullable: true, example: 'confirm a shared understanding' })
  title!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'B1' })
  level!: string | null;

  @ApiProperty({ description: 'Exercises that train the task' })
  exercises!: number;

  @ApiProperty({ description: 'Dialogue turns and whole exercises that name it' })
  places!: number;

  @ApiProperty({ description: 'Places without `yes` / `partly`: the AI cannot mark them' })
  withoutCriteria!: number;
}

export class SpeechTaskSummaryResponseDto implements SpeechTaskSummary {
  @ApiProperty({ format: 'uuid' })
  containerId!: string;

  @ApiProperty({ enum: ['draft', 'published'] })
  version!: AtomCoverageVersionScope;

  @ApiProperty({ type: [SpeechTaskSummaryEntryDto] })
  tasks!: SpeechTaskSummaryEntryDto[];
}
