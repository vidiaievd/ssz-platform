import { ApiProperty } from '@nestjs/swagger';

const RATINGS = ['GOOD', 'HARD', 'AGAIN'];

export class AdvisoryCountsDto {
  @ApiProperty({ description: 'Advisory reviews asked for at hand-in', example: 120 })
  requested!: number;

  @ApiProperty({ description: 'Of that work, rated by the learner (with a suggestion on screen or not)', example: 96 })
  rated!: number;

  @ApiProperty({ description: 'Rated before a review was ready, or with none coming', example: 6 })
  ratedWithoutSuggestion!: number;

  @ApiProperty({ description: 'Rated beside a suggestion', example: 90 })
  confirmed!: number;

  @ApiProperty({ description: 'Of `confirmed`, the learner took the suggested button', example: 72 })
  agreed!: number;

  @ApiProperty({ description: 'requested − rated: work memory heard nothing about', example: 24 })
  unconfirmed!: number;

  @ApiProperty({ type: Number, nullable: true, description: 'unconfirmed / requested; null with none requested', example: 0.2 })
  unconfirmedRate!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'agreed / confirmed; null with none confirmed', example: 0.8 })
  agreementRate!: number | null;
}

export class AdvisoryMatrixCellDto {
  @ApiProperty({ enum: RATINGS, example: 'HARD' }) suggested!: string;
  @ApiProperty({ enum: RATINGS, example: 'GOOD' }) chosen!: string;
  @ApiProperty({ example: 7 }) count!: number;
}

export class AdvisoryModelGroupDto {
  @ApiProperty({ type: String, nullable: true, description: 'ai-service registry model id; null when the review did not name it', example: '7b0c…' })
  modelId!: string | null;

  @ApiProperty({ example: 90 }) confirmed!: number;
  @ApiProperty({ example: 72 }) agreed!: number;

  @ApiProperty({ type: Number, nullable: true, example: 0.8 })
  agreementRate!: number | null;

  @ApiProperty({ type: [AdvisoryMatrixCellDto], description: 'Suggested × chosen pairs seen (zero cells left out)' })
  matrix!: AdvisoryMatrixCellDto[];
}

export class AdvisoryTemplateGroupDto extends AdvisoryCountsDto {
  @ApiProperty({ type: String, nullable: true, description: 'Exercise template', example: 'translate_to_target' })
  templateCode!: string | null;

  @ApiProperty({ type: [AdvisoryModelGroupDto] })
  models!: AdvisoryModelGroupDto[];
}

export class AdvisoryAgreementDto {
  @ApiProperty({ type: String, nullable: true, example: '2026-12-01' }) from!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '2026-12-31' }) to!: string | null;

  @ApiProperty({ type: AdvisoryCountsDto })
  totals!: AdvisoryCountsDto;

  @ApiProperty({ type: [AdvisoryTemplateGroupDto], description: 'Most requested first' })
  templates!: AdvisoryTemplateGroupDto[];
}
