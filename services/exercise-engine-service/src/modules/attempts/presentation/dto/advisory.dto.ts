import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { LearnerAiMarkDto, LearnerAiRemarkDto } from '../../../ai-drafts/presentation/dto/learner-ai-review.dto.js';

export class AdvisorySpeechWordDto {
  @ApiProperty({ example: 'tallene' })
  text!: string;

  @ApiProperty({ example: false, description: 'Both recognizers heard this word. Show the others as unsure: no remark is made on them.' })
  agreed!: boolean;

  @ApiPropertyOptional({ nullable: true, example: 'tårene', description: 'What the other recognizer heard in its place.' })
  other!: string | null;
}

export class AdvisorySpeechPromptDto {
  @ApiProperty({ example: 'p2', description: 'The prompt id.' })
  itemId!: string;

  @ApiProperty({
    enum: ['reviewed', 'unclear'],
    description: '`unclear` — the speech could not be made out: no marks and no remarks, not a zero; offer to record again.',
  })
  status!: 'reviewed' | 'unclear';

  @ApiProperty({ type: [AdvisorySpeechWordDto], description: 'What AI heard, in order.' })
  words!: AdvisorySpeechWordDto[];

  @ApiProperty({ type: [LearnerAiMarkDto], description: 'Marks on the criteria with `marked: true`; empty when `unclear`.' })
  marks!: LearnerAiMarkDto[];

  @ApiPropertyOptional({ nullable: true, example: 8, description: 'Rubric points of this prompt; null when `unclear`.' })
  points!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 9 })
  max!: number | null;
}

export class AdvisorySpeechCriterionDto {
  @ApiProperty({ example: 'content' })
  id!: string;

  @ApiProperty({ example: 'Innhold' })
  name!: string;

  @ApiProperty({ enum: [1, 2], example: 2 })
  weight!: 1 | 2;

  @ApiProperty({ example: true, description: '`false` — judged by ear (pronunciation, fluency): AI does not mark it here.' })
  marked!: boolean;
}

/** What only a live answer has — a `read_aloud` monologue or dialogue (plan 104). */
export class AdvisorySpeechDto {
  @ApiProperty({ example: 24, description: 'Rubric points over the prompts reviewed.' })
  points!: number;

  @ApiProperty({ example: 27 })
  max!: number;

  @ApiProperty({ type: [AdvisorySpeechCriterionDto], description: 'The rubric lines the author shows to learners.' })
  criteria!: AdvisorySpeechCriterionDto[];

  @ApiProperty({ type: [AdvisorySpeechPromptDto], description: 'Every prompt recorded in this try, in order.' })
  prompts!: AdvisorySpeechPromptDto[];
}

export class SpeechMarkResponseDto {
  @ApiPropertyOptional({ nullable: true, example: 'p2', description: 'The prompt; null — the work as a whole.' })
  itemKey!: string | null;

  @ApiProperty({ example: 'forstaa.bekrefte', description: 'The speech task (`GET speech-tasks` names it).' })
  taskKey!: string;

  @ApiProperty({ enum: ['yes', 'partly', 'no'], description: 'Done, half done, not done.' })
  result!: 'yes' | 'partly' | 'no';

  @ApiProperty({ example: 'Du spurte hva kunden mente før du svarte.', description: 'One sentence: why.' })
  reason!: string;

  @ApiProperty({ example: false, description: 'The learner disagrees with this mark (`PUT …/advisory/speech-marks/:index`). The mark stands.' })
  disputed!: boolean;
}

export class AdvisoryRemarkDto extends LearnerAiRemarkDto {
  @ApiProperty({
    example: false,
    description: 'The learner withdrew this remark (`PUT …/advisory/remarks/:index`): its rule is not brought back sooner.',
  })
  disputed!: boolean;
}

export class DisputeAdvisoryRequestDto {
  @ApiProperty({ example: true, description: '`true` — I disagree; `false` — take it back.' })
  @IsBoolean()
  disputed!: boolean;
}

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
      'The rating to highlight; `ready` only, and null when under half of a live answer was made out. ' +
      'AGAIN is highlighted but never preselected — a lapse is the learner\'s own choice.',
  })
  suggestedRating!: 'GOOD' | 'HARD' | 'AGAIN' | null;

  @ApiPropertyOptional({ nullable: true, description: 'The model\'s summary, written to the learner; `ready` only.' })
  comment!: string | null;

  @ApiProperty({ type: [AdvisoryRemarkDto], description: 'The model\'s remarks; empty unless `ready`.' })
  remarks!: AdvisoryRemarkDto[];

  @ApiPropertyOptional({
    type: [LearnerAiMarkDto],
    nullable: true,
    description: 'An essay with a rubric: the model\'s mark per criterion of the attempt\'s `rubricSnapshot`.',
  })
  marks!: LearnerAiMarkDto[] | null;

  @ApiPropertyOptional({ type: AdvisorySpeechDto, nullable: true, description: 'A live answer only; null on a text work and unless `ready`.' })
  speech!: AdvisorySpeechDto | null;

  @ApiProperty({ type: [SpeechMarkResponseDto], description: 'Speech tasks AI marked, on a live answer or a text work, apart from the points; a task without a mark is absent.' })
  speechMarks!: SpeechMarkResponseDto[];

  @ApiPropertyOptional({
    nullable: true,
    example: '2027-01-14T00:00:00.000Z',
    description: '`unavailable` because the month\'s reviews are spent: when they come back. Null for any other cause.',
  })
  availableAt!: string | null;
}

/** The compact form a list row carries: the suggestion beside the learner's own rating. */
export class AdvisorySummaryDto {
  @ApiProperty({ enum: ['pending', 'ready', 'unavailable'], example: 'ready' })
  status!: 'pending' | 'ready' | 'unavailable';

  @ApiPropertyOptional({ enum: ['GOOD', 'HARD', 'AGAIN'], nullable: true, example: 'GOOD' })
  suggestedRating!: 'GOOD' | 'HARD' | 'AGAIN' | null;
}
