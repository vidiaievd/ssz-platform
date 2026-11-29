import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { SELF_RATINGS, type SelfRating } from '../../domain/entities/attempt.entity.js';

export class SelfRatingRequestDto {
  @ApiProperty({
    enum: SELF_RATINGS,
    example: 'GOOD',
    description:
      'How it went, read against the author\'s answer: GOOD — said what was asked, HARD — got there ' +
      'with gaps, AGAIN — missed it. Reaches memory as 90 / 70 / 0.',
  })
  @IsIn(SELF_RATINGS as unknown as string[])
  rating!: SelfRating;
}

export class SelfRatingResponseDto {
  @ApiProperty({ format: 'uuid' })
  attemptId!: string;

  @ApiProperty({ enum: SELF_RATINGS })
  rating!: SelfRating;

  @ApiProperty({ example: '2026-11-29T12:00:00.000Z' })
  ratedAt!: string;
}
