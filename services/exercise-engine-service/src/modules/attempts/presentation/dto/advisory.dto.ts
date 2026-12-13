import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LearnerAiMarkDto, LearnerAiRemarkDto } from '../../../ai-drafts/presentation/dto/learner-ai-review.dto.js';

/**
 * A model's advisory review of work nobody reviews (plan 91, 1.8-91): it suggests a rating,
 * the learner's own choice is what counts. The learner may rate the work whatever the status.
 */
export class AdvisoryDto {
  @ApiProperty({
    enum: ['pending', 'ready', 'unavailable'],
    example: 'ready',
    description:
      '`pending` — AI is reading (show «AI is reading…»); `ready` — the review and its suggestion; ' +
      '`unavailable` — no review is coming (call failed, credits spent, or no answer within 10 minutes): rate alone.',
  })
  status!: 'pending' | 'ready' | 'unavailable';

  @ApiPropertyOptional({
    enum: ['GOOD', 'HARD', 'AGAIN'],
    nullable: true,
    example: 'HARD',
    description:
      'The rating to highlight; `ready` only. AGAIN is highlighted but never preselected — a lapse is the learner\'s own choice.',
  })
  suggestedRating!: 'GOOD' | 'HARD' | 'AGAIN' | null;

  @ApiPropertyOptional({ nullable: true, description: 'The model\'s summary, written to the learner; `ready` only.' })
  comment!: string | null;

  @ApiProperty({ type: [LearnerAiRemarkDto], description: 'The model\'s remarks; empty unless `ready`.' })
  remarks!: LearnerAiRemarkDto[];

  @ApiPropertyOptional({
    type: [LearnerAiMarkDto],
    nullable: true,
    description: 'An essay with a rubric: the model\'s mark per criterion of the attempt\'s `rubricSnapshot`.',
  })
  marks!: LearnerAiMarkDto[] | null;
}

/** The compact form a list row carries: the suggestion beside the learner's own rating. */
export class AdvisorySummaryDto {
  @ApiProperty({ enum: ['pending', 'ready', 'unavailable'], example: 'ready' })
  status!: 'pending' | 'ready' | 'unavailable';

  @ApiPropertyOptional({ enum: ['GOOD', 'HARD', 'AGAIN'], nullable: true, example: 'GOOD' })
  suggestedRating!: 'GOOD' | 'HARD' | 'AGAIN' | null;
}
