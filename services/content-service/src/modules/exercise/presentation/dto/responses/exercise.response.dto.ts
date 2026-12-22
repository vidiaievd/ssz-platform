import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExerciseEntity } from '../../../domain/entities/exercise.entity.js';
import { ExerciseInstructionResponseDto } from './exercise-instruction.response.dto.js';
import { studentSafeContent } from '../../../domain/services/student-safe-content.js';
import { orderByInstructionLanguage } from '../../../domain/services/instruction-language-order.js';

export class ExerciseResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-...' })
  id!: string;

  @ApiProperty({ example: 'uuid-of-template' })
  exerciseTemplateId!: string;

  @ApiProperty({ example: 'multiple_choice' })
  templateCode!: string;

  @ApiPropertyOptional({
    example: 'Kjønn på substantiv',
    nullable: true,
    description: "The author's own title; null when the exercise has none.",
  })
  title!: string | null;

  @ApiProperty({ example: 'no' })
  targetLanguage!: string;

  @ApiProperty({
    example: 'ru',
    description:
      "The language the exercise's texts are written in (instruction, explanations) — the reader's " +
      'fallback after their own language, and the instruction an editor opens.',
  })
  sourceLanguage!: string;

  @ApiProperty({ example: 'A1', enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] })
  difficultyLevel!: string;

  @ApiProperty({ type: 'object', additionalProperties: true })
  content!: Record<string, unknown>;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, nullable: true })
  answerCheckSettings!: Record<string, unknown> | null;

  @ApiProperty({ example: 'uuid-of-owner-user' })
  ownerUserId!: string;

  @ApiPropertyOptional({ example: 'uuid-of-owner-school', nullable: true })
  ownerSchoolId!: string | null;

  @ApiProperty({ example: 'public', enum: ['public', 'school_private', 'shared', 'private'] })
  visibility!: string;

  @ApiPropertyOptional({ example: 60, nullable: true })
  estimatedDurationSeconds!: number | null;

  @ApiPropertyOptional({ type: [ExerciseInstructionResponseDto], nullable: true })
  instructions!: ExerciseInstructionResponseDto[] | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiPropertyOptional()
  deletedAt!: Date | null;

  /**
   * The instructions, with the one the caller asked for first.
   *
   * `/display` takes a `lang` and every client reads `instructions[0]`, so the order of
   * this array *is* the answer to that question — and the order it used to have was
   * whatever the database returned. A learner reading the app in Ukrainian was shown the
   * English instruction, on every exercise that has more than one (found 06.09.2026).
   *
   * Ordered rather than filtered: the list is small, an authoring screen has a use for
   * the rest of it, and dropping languages here would make the endpoint answer a
   * different question than the one it has always answered. The chain is the envelope's
   * (`instruction-language-order.ts`, plan 100 Р4) — the asked-for language, then the
   * exercise's own, then English, then whatever there is — so the two paths cannot drift
   * into disagreeing about which instruction a learner gets. Without `lang` the exercise's
   * own language comes first.
   */
  private static ordered(
    instructions: ExerciseInstructionResponseDto[],
    preferredLanguage: string | undefined,
    sourceLanguage: string,
  ): ExerciseInstructionResponseDto[] {
    return orderByInstructionLanguage(
      instructions,
      (dto) => dto.instructionLanguage,
      preferredLanguage,
      sourceLanguage,
    );
  }

  static from(entity: ExerciseEntity, preferredLanguage?: string): ExerciseResponseDto {
    const dto = new ExerciseResponseDto();
    dto.id = entity.id;
    dto.exerciseTemplateId = entity.exerciseTemplateId;
    dto.templateCode = entity.templateCode;
    dto.title = entity.title;
    dto.targetLanguage = entity.targetLanguage;
    dto.sourceLanguage = entity.sourceLanguage;
    dto.difficultyLevel = entity.difficultyLevel;
    // Not `entity.content`. For word_bank_gap_fill the answers are inside the
    // sentences, so the raw content is only safe where the expected answers are
    // served too — which is `ExerciseWithAnswersResponseDto` below and nowhere
    // else. Masking here rather than in one handler means a new endpoint that
    // returns this DTO is safe by default instead of by remembering.
    dto.content = studentSafeContent(entity.templateCode, entity.content, entity.expectedAnswers);
    dto.answerCheckSettings = entity.answerCheckSettings;
    dto.ownerUserId = entity.ownerUserId;
    dto.ownerSchoolId = entity.ownerSchoolId;
    dto.visibility = entity.visibility;
    dto.estimatedDurationSeconds = entity.estimatedDurationSeconds;
    dto.instructions = entity.instructions
      ? ExerciseResponseDto.ordered(
          entity.instructions.map((i) => ExerciseInstructionResponseDto.from(i)),
          preferredLanguage,
          entity.sourceLanguage,
        )
      : null;
    dto.createdAt = entity.createdAt;
    dto.updatedAt = entity.updatedAt;
    dto.deletedAt = entity.deletedAt;
    return dto;
  }
}

/** Same as ExerciseResponseDto but includes expectedAnswers. Used by owner/engine endpoints. */
export class ExerciseWithAnswersResponseDto extends ExerciseResponseDto {
  @ApiProperty({ type: 'object', additionalProperties: true })
  expectedAnswers!: Record<string, unknown>;

  @ApiProperty({
    example: true,
    description:
      'Whether this exercise holds an edit students cannot see yet. True only until the ' +
      'container placing it is published, which releases the edit.',
  })
  hasDraft!: boolean;

  /**
   * `scope` decides which document comes back. `live` — what a student is being
   * served right now, which is what the grading engine must score against.
   * `draft` — what the author last wrote, which is what the editor must reopen.
   *
   * Defaulting to `live` keeps every existing caller answering the question it
   * was already asking; only authoring has to say it wants the unreleased work.
   */
  static fromWithAnswers(
    entity: ExerciseEntity,
    scope: 'live' | 'draft' = 'live',
  ): ExerciseWithAnswersResponseDto {
    const draft = scope === 'draft';
    const dto = ExerciseResponseDto.from(entity) as ExerciseWithAnswersResponseDto;
    // The authoring and grading read. Undo the masking the base mapper applied:
    // a caller entitled to the expected answers is entitled to the content that
    // holds them, and the builder cannot edit a sentence it cannot see.
    dto.content = draft ? entity.authoringContent : entity.content;
    dto.expectedAnswers = draft ? entity.authoringExpectedAnswers : entity.expectedAnswers;
    dto.answerCheckSettings = draft
      ? entity.authoringAnswerCheckSettings
      : entity.answerCheckSettings;
    // The token an autosaving editor sends back; it follows the draft.
    dto.updatedAt = draft ? entity.contentUpdatedAt : entity.updatedAt;
    dto.instructions = entity.instructions
      ? entity.instructions.map((i) => ExerciseInstructionResponseDto.from(i, scope))
      : null;
    dto.hasDraft = entity.hasDraft;
    return dto;
  }
}
