import type { Exercise, ExerciseInstruction } from '../../../../../../generated/prisma/client.js';
import { $Enums, Prisma } from '../../../../../../generated/prisma/client.js';
import { ExerciseEntity } from '../../../domain/entities/exercise.entity.js';
import { ExerciseInstructionMapper } from './exercise-instruction.mapper.js';
import {
  prismaDifficultyToDomain,
  domainDifficultyToPrisma,
  prismaVisibilityToDomain,
  domainVisibilityToPrisma,
} from './enum-converters.js';

// The repository always loads exercises with their template (select code only).
// This avoids a separate query and provides templateCode for event payloads.
export type ExerciseWithTemplate = Exercise & {
  template: { code: string };
  instructions?: ExerciseInstruction[];
};

export interface ExerciseCreateData {
  id: string;
  exerciseTemplateId: string;
  title: string | null;
  targetLanguage: string;
  sourceLanguage: string;
  difficultyLevel: $Enums.DifficultyLevel;
  content: Prisma.InputJsonValue;
  expectedAnswers: Prisma.InputJsonValue;
  answerCheckSettings: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  draftContent: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  draftExpectedAnswers: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  draftAnswerCheckSettings: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  draftUpdatedAt: Date | null;
  skillsOverride: string[];
  focusOverride: string[];
  overrideSetAt: Date | null;
  ownerUserId: string;
  ownerSchoolId: string | null;
  visibility: $Enums.Visibility;
  estimatedDurationSeconds: number | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export type ExerciseUpdateData = Partial<
  Omit<
    ExerciseCreateData,
    | 'id'
    | 'exerciseTemplateId'
    | 'targetLanguage'
    | 'sourceLanguage'
    | 'ownerUserId'
    | 'ownerSchoolId'
    | 'createdAt'
  >
>;

export class ExerciseMapper {
  static toDomain(raw: ExerciseWithTemplate): ExerciseEntity {
    const instructions = raw.instructions
      ? raw.instructions.map((i) => ExerciseInstructionMapper.toDomain(i))
      : null;

    return ExerciseEntity.reconstitute(raw.id, {
      exerciseTemplateId: raw.exerciseTemplateId,
      templateCode: raw.template.code,
      title: raw.title,
      targetLanguage: raw.targetLanguage,
      sourceLanguage: raw.sourceLanguage,
      difficultyLevel: prismaDifficultyToDomain(raw.difficultyLevel),
      content: raw.content as Record<string, unknown>,
      expectedAnswers: raw.expectedAnswers as Record<string, unknown>,
      answerCheckSettings: raw.answerCheckSettings as Record<string, unknown> | null,
      // `draft_updated_at` is the flag: with it set, the sibling columns are the
      // complete document waiting to be released.
      draft:
        raw.draftUpdatedAt === null
          ? null
          : {
              content: raw.draftContent as Record<string, unknown>,
              expectedAnswers: raw.draftExpectedAnswers as Record<string, unknown>,
              answerCheckSettings: raw.draftAnswerCheckSettings as Record<string, unknown> | null,
              updatedAt: raw.draftUpdatedAt,
            },
      // `override_set_at` is the marker, exactly as `draft_updated_at` is above: the two
      // arrays mean nothing without it, because an empty Postgres array cannot tell
      // "nobody spoke" apart from "the author says: nothing".
      skillOverride:
        raw.overrideSetAt === null
          ? null
          : {
              skills: raw.skillsOverride,
              focus: raw.focusOverride,
              setAt: raw.overrideSetAt,
            },
      ownerUserId: raw.ownerUserId,
      ownerSchoolId: raw.ownerSchoolId,
      visibility: prismaVisibilityToDomain(raw.visibility),
      estimatedDurationSeconds: raw.estimatedDurationSeconds,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      deletedAt: raw.deletedAt,
      instructions,
    });
  }

  static toCreateData(entity: ExerciseEntity): ExerciseCreateData {
    return {
      id: entity.id,
      exerciseTemplateId: entity.exerciseTemplateId,
      title: entity.title,
      targetLanguage: entity.targetLanguage,
      sourceLanguage: entity.sourceLanguage,
      difficultyLevel: domainDifficultyToPrisma(entity.difficultyLevel),
      content: entity.content as Prisma.InputJsonValue,
      expectedAnswers: entity.expectedAnswers as Prisma.InputJsonValue,
      answerCheckSettings: (entity.answerCheckSettings ?? Prisma.JsonNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      // No draft is SQL NULL, as the draft promoter leaves it: a JSON `null` here read as
      // "a draft" to any query that tested the column instead of `draft_updated_at`.
      draftContent: (entity.draft?.content ?? Prisma.DbNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      draftExpectedAnswers: (entity.draft?.expectedAnswers ?? Prisma.DbNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      draftAnswerCheckSettings: (entity.draft?.answerCheckSettings ?? Prisma.DbNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      draftUpdatedAt: entity.draft?.updatedAt ?? null,
      skillsOverride: entity.skillOverride?.skills ?? [],
      focusOverride: entity.skillOverride?.focus ?? [],
      overrideSetAt: entity.skillOverride?.setAt ?? null,
      ownerUserId: entity.ownerUserId,
      ownerSchoolId: entity.ownerSchoolId,
      visibility: domainVisibilityToPrisma(entity.visibility),
      estimatedDurationSeconds: entity.estimatedDurationSeconds,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      deletedAt: entity.deletedAt,
    };
  }

  static toUpdateData(entity: ExerciseEntity): ExerciseUpdateData {
    return {
      title: entity.title,
      difficultyLevel: domainDifficultyToPrisma(entity.difficultyLevel),
      content: entity.content as Prisma.InputJsonValue,
      expectedAnswers: entity.expectedAnswers as Prisma.InputJsonValue,
      answerCheckSettings: (entity.answerCheckSettings ?? Prisma.JsonNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      // No draft is SQL NULL, as the draft promoter leaves it: a JSON `null` here read as
      // "a draft" to any query that tested the column instead of `draft_updated_at`.
      draftContent: (entity.draft?.content ?? Prisma.DbNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      draftExpectedAnswers: (entity.draft?.expectedAnswers ?? Prisma.DbNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      draftAnswerCheckSettings: (entity.draft?.answerCheckSettings ?? Prisma.DbNull) as
        | Prisma.InputJsonValue
        | Prisma.NullableJsonNullValueInput,
      draftUpdatedAt: entity.draft?.updatedAt ?? null,
      skillsOverride: entity.skillOverride?.skills ?? [],
      focusOverride: entity.skillOverride?.focus ?? [],
      overrideSetAt: entity.skillOverride?.setAt ?? null,
      visibility: domainVisibilityToPrisma(entity.visibility),
      estimatedDurationSeconds: entity.estimatedDurationSeconds,
      updatedAt: entity.updatedAt,
      deletedAt: entity.deletedAt,
    };
  }
}
