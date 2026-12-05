import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MyPlacementDto {
  @ApiProperty({ format: 'uuid' })
  exerciseId!: string;

  @ApiProperty({ format: 'uuid', description: 'The course the learner last worked on the exercise in.' })
  courseId!: string;

  @ApiPropertyOptional({
    nullable: true,
    format: 'uuid',
    description: 'The unit the exercise sits in; null when it is in no unit any more.',
  })
  unitId!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    example: 'Leksjon 19',
    description: 'The unit title — tells two untitled exercises of one type apart.',
  })
  unitTitle!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    example: 'Familien',
    description: "The author's own title, read live; null for an untitled exercise (name it by templateCode).",
  })
  exerciseTitle!: string | null;

  @ApiProperty({ example: 'word_bank_gap_fill', description: 'Names an untitled exercise by its type.' })
  templateCode!: string;
}

export class MyPlacementsResponseDto {
  @ApiProperty({
    type: [MyPlacementDto],
    description: 'One row per asked exercise the learner has worked on in a course; the others are absent.',
  })
  items!: MyPlacementDto[];
}
