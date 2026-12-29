import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsUUID, Max, Min, ValidateIf } from 'class-validator';

export class WordCheckAccessRequestDto {
  @ApiProperty({ example: '7c9e6679-7425-40de-944b-e07fc1f90ae7' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ type: String, nullable: true, description: "The school whose `ai.practice` pays; null — the learner's own plan" })
  @ValidateIf((o: WordCheckAccessRequestDto) => o.schoolId !== null)
  @IsUUID()
  schoolId!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 50,
    description: "The learner's credits per calendar month (UTC) at the school; null = no limit",
  })
  @ValidateIf((o: WordCheckAccessRequestDto) => o.perLearnerMonthlyCredits !== null)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(1_000_000)
  perLearnerMonthlyCredits!: number | null;
}

export class WordCheckAccessResponseDto {
  @ApiProperty({ enum: ['available', 'refused', 'failed'] }) status!: string;
  @ApiPropertyOptional({ type: [String], example: ['nb'], description: 'When available: the languages whose words are heard' })
  languages?: string[];
  @ApiPropertyOptional({ enum: ['not_available', 'pool_empty', 'learner_limit'], description: 'When refused' }) reason?: string;
  @ApiPropertyOptional({ type: String, format: 'date-time', description: 'When refused, if known: when the allowance renews' })
  periodEnd?: string;
  @ApiPropertyOptional({ enum: ['gate_unavailable'], description: 'When failed' }) errorCode?: string;
}
