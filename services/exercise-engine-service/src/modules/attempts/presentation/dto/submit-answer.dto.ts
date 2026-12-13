import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { AudioTranscriptDto } from './audio-transcript.dto.js';
import { AdvisoryDto } from './advisory.dto.js';
import { Allow, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class SubmitAnswerRequestDto {
  @ApiProperty({ description: 'Submitted answer payload — shape depends on templateCode' })
  @Allow()
  submittedAnswer!: unknown;

  @ApiProperty({ description: 'Time spent on this submission in seconds', minimum: 0 })
  @IsInt()
  @Min(0)
  timeSpentSeconds!: number;

  @ApiPropertyOptional({ description: 'BCP 47 locale for feedback localisation (e.g. "no", "en")' })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  locale?: string;
}

export class FeedbackDto {
  @ApiProperty()
  summary!: string;

  @ApiPropertyOptional({ type: [String] })
  hints?: string[];

  @ApiPropertyOptional()
  correctAnswer?: unknown;
}

export class SubmitAnswerResponseDto {
  @ApiProperty()
  attemptId!: string;

  @ApiProperty()
  correct!: boolean;

  @ApiPropertyOptional({ nullable: true })
  score!: number | null;

  @ApiPropertyOptional({
    example: true,
    description:
      'Whether the scored attempt counts as passed (the verdict progress and SRS get). Can be ' +
      'true while `correct` is false — a set scored by share, 3 of 4 right. Absent when nothing ' +
      'was scored: a check of one open question, or an answer sent to review.',
  })
  passed?: boolean;

  @ApiProperty()
  requiresReview!: boolean;

  @ApiPropertyOptional({
    enum: ['teacher', 'ai', 'advisory', 'none'],
    example: 'none',
    description:
      'Who will read an answer that requires review: the school\'s teacher, a model (self-study ' +
      'with ai.review_direct), a model in advisory mode (self-study with ai.review_advisory, plan 91 ' +
      '1.8-91: the attempt is closed as no_reviewer, the learner rates it, the model suggests the ' +
      'rating — see `advisory`), or nobody — then the attempt is closed as no_reviewer and nothing ' +
      'more will come. Absent when nothing went to review.',
  })
  reviewer?: 'teacher' | 'ai' | 'advisory' | 'none';

  @ApiPropertyOptional({
    example: false,
    description:
      'With reviewer `teacher`: the school has a model answer first (plan 80, ai_then_teacher / ' +
      'ai_with_sampling) — its provisional verdict arrives as `provisionalVerdict` on the attempt ' +
      'before the teacher\'s. Absent when nothing went to review.',
  })
  aiFirst?: boolean;

  @ApiProperty({ type: FeedbackDto })
  feedback!: FeedbackDto;

  @ApiPropertyOptional({
    description:
      'Per-item validator output where it is meant for the learner. Present for word_bank_gap_fill as `{ totalGaps, correctGaps, gaps: [{ gapKey, correct, explanation }] }`, for match_pairs as `{ totalPairs, correctPairs, pairs: [{ pairId, correct, explanation }] }` (filled slots only), and for translate_* as the per-sentence routing. Absent for every other template, whose details carry the answer itself.',
  })
  details?: unknown;

  @ApiPropertyOptional({
    type: AudioTranscriptDto,
    description:
      'What the clip said. Present only for a listening exercise with transcriptWhen=after, ' +
      'and only once the exercise is finished — one clip covers the whole set.',
  })
  audioTranscript?: AudioTranscriptDto;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description:
      'The author\'s answer, when this hand-in already opens it (plan 91, 1a.3a): NO_REVIEWER or a ' +
      'machine verdict under `afterGraded`, any hand-in under `afterSubmit` / `onClose`. Same shape as ' +
      '`key` on `GET …/attempts/:id`; absent otherwise.',
  })
  key?: object;

  @ApiPropertyOptional({
    type: AdvisoryDto,
    description: 'With reviewer `advisory`: the model\'s review as it stands — `pending` at hand-in.',
  })
  advisory?: AdvisoryDto | null;
}
