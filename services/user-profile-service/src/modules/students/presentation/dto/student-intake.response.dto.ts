import { ApiProperty } from '@nestjs/swagger';
import type {
  StudentIntakeDto,
  StudentIntakeGoalDto,
  StudentIntakeLanguageDto,
} from '../../application/dto/student-intake.dto.js';

export class StudentIntakeGoalResponseDto implements StudentIntakeGoalDto {
  @ApiProperty({ example: 'exam' })
  goal!: string;

  @ApiProperty({ nullable: true, example: 'norskproven_b1_b2', type: String })
  goalDetail!: string | null;

  @ApiProperty({ nullable: true, type: String })
  goalNote!: string | null;
}

export class StudentIntakeLanguageResponseDto implements StudentIntakeLanguageDto {
  @ApiProperty({ example: 'nb' })
  code!: string;

  @ApiProperty({ nullable: true, example: 'A2', type: String })
  level!: string | null;

  @ApiProperty({
    type: [StudentIntakeGoalResponseDto],
    description: 'In the learner\'s order — the first is the main goal; empty — language added before the questionnaire',
  })
  goals!: StudentIntakeGoalResponseDto[];

  @ApiProperty({
    nullable: true,
    example: 'exam',
    type: String,
    description: 'The main goal (= goals[0]) for clients that know one goal only',
  })
  goal!: string | null;

  @ApiProperty({ nullable: true, example: 'norskproven_b1_b2', type: String })
  goalDetail!: string | null;

  @ApiProperty({ nullable: true, type: String })
  goalNote!: string | null;

  @ApiProperty({ nullable: true, example: '2027-05-18', type: String })
  deadline!: string | null;
}

export class StudentIntakeResponseDto implements StudentIntakeDto {
  @ApiProperty({
    nullable: true,
    type: String,
    example: '2026-12-03T10:00:00.000Z',
    description: 'null — onboarding not done; the clients open it',
  })
  onboardingCompletedAt!: string | null;

  @ApiProperty({ example: 'Olena' })
  displayName!: string;

  @ApiProperty({ example: 'uk' })
  uiLocale!: string;

  @ApiProperty({ nullable: true, type: String, example: 'uk', description: 'null — the interface language' })
  explanationLanguage!: string | null;

  @ApiProperty({ nullable: true, type: String, example: 'uk' })
  nativeLanguage!: string | null;

  @ApiProperty({ type: [StudentIntakeLanguageResponseDto] })
  languages!: StudentIntakeLanguageResponseDto[];

  @ApiProperty({ type: [String], example: ['de'] })
  languagesOfInterest!: string[];

  @ApiProperty({ type: [String], example: ['technology', 'travel'], description: 'Main interests (≤ 3 with a main own one)' })
  interests!: string[];

  @ApiProperty({ type: [String], example: ['news', 'nature'], description: 'Extra interests' })
  extraInterests!: string[];

  @ApiProperty({ nullable: true, type: String })
  interestNote!: string | null;

  @ApiProperty({ example: false, description: 'The own interest is an extra one; false when there is none' })
  interestNoteExtra!: boolean;

  @ApiProperty({ nullable: true, type: Number, example: 10 })
  dailyGoalMin!: number | null;
}
