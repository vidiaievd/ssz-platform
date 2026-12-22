import type { Container } from '../../../../../../generated/prisma/client.js';
import { $Enums, Prisma } from '../../../../../../generated/prisma/client.js';
import { parseRecipe, type Recipe } from '@ssz/shared-kernel/skills';
import { ContainerEntity } from '../../../domain/entities/container.entity.js';
import {
  prismaContainerTypeToDomain,
  domainContainerTypeToPrisma,
  prismaDifficultyToDomain,
  domainDifficultyToPrisma,
  prismaVisibilityToDomain,
  domainVisibilityToPrisma,
  prismaAccessTierToDomain,
  domainAccessTierToPrisma,
  prismaLevelSystemToDomain,
  domainLevelSystemToPrisma,
  prismaGatingModeToDomain,
  domainGatingModeToPrisma,
  prismaMaintenanceStatusToDomain,
  domainMaintenanceStatusToPrisma,
  prismaMaintenanceSourceToDomain,
  domainMaintenanceSourceToPrisma,
} from './enum-converters.js';

// Shape of data passed to prisma.container.create({ data: ... })
export interface ContainerCreateData {
  id: string;
  slug: string | null;
  containerType: $Enums.ContainerType;
  targetLanguage: string;
  baseLanguage: string;
  difficultyLevel: $Enums.DifficultyLevel;
  title: string;
  description: string | null;
  coverImageMediaId: string | null;
  ownerUserId: string;
  ownerSchoolId: string | null;
  visibility: $Enums.Visibility;
  accessTier: $Enums.AccessTier;
  levelSystem: $Enums.LevelSystem;
  gatingMode: $Enums.GatingMode;
  reviewRespondWithinHours: number | null;
  reviewAutoAcceptAfterHours: number | null;
  reviewTeacherTemplates: string[];
  coverageRecipe: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  learningGoals: string[];
  currentPublishedVersionId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  archivedAt: Date | null;
  maintenanceStatus: $Enums.MaintenanceStatus;
  maintenanceSource: $Enums.MaintenanceSource | null;
  maintenanceChangedAt: Date | null;
  ownerSchoolName: string | null;
}

// Shape of data passed to prisma.container.update({ data: ... })
export type ContainerUpdateData = Partial<Omit<ContainerCreateData, 'id' | 'createdAt'>>;

// `Prisma.DbNull`, not `JsonNull`: null here means "inherit", and a JSON `null` stored in
// the column would read back as a recipe nobody wrote.
function recipeToJson(
  recipe: Recipe | null,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput {
  return recipe === null ? Prisma.DbNull : (recipe as unknown as Prisma.InputJsonValue);
}

export class ContainerMapper {
  static toDomain(raw: Container): ContainerEntity {
    return ContainerEntity.reconstitute(raw.id, {
      slug: raw.slug,
      containerType: prismaContainerTypeToDomain(raw.containerType),
      targetLanguage: raw.targetLanguage,
      baseLanguage: raw.baseLanguage,
      difficultyLevel: prismaDifficultyToDomain(raw.difficultyLevel),
      title: raw.title,
      description: raw.description,
      coverImageMediaId: raw.coverImageMediaId,
      ownerUserId: raw.ownerUserId,
      ownerSchoolId: raw.ownerSchoolId,
      visibility: prismaVisibilityToDomain(raw.visibility),
      accessTier: prismaAccessTierToDomain(raw.accessTier),
      levelSystem: prismaLevelSystemToDomain(raw.levelSystem),
      gatingMode: prismaGatingModeToDomain(raw.gatingMode),
      reviewRespondWithinHours: raw.reviewRespondWithinHours,
      reviewAutoAcceptAfterHours: raw.reviewAutoAcceptAfterHours,
      reviewTeacherTemplates: raw.reviewTeacherTemplates,
      // Lenient on the way out: a value an axis has since retired costs its rule only.
      coverageRecipe: raw.coverageRecipe === null ? null : parseRecipe(raw.coverageRecipe),
      learningGoals: raw.learningGoals,
      currentPublishedVersionId: raw.currentPublishedVersionId,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      deletedAt: raw.deletedAt,
      archivedAt: raw.archivedAt,
      maintenanceStatus: prismaMaintenanceStatusToDomain(raw.maintenanceStatus),
      maintenanceSource: prismaMaintenanceSourceToDomain(raw.maintenanceSource),
      maintenanceChangedAt: raw.maintenanceChangedAt,
      ownerSchoolName: raw.ownerSchoolName,
    });
  }

  static toCreateData(entity: ContainerEntity): ContainerCreateData {
    return {
      id: entity.id,
      slug: entity.slug,
      containerType: domainContainerTypeToPrisma(entity.containerType),
      targetLanguage: entity.targetLanguage,
      baseLanguage: entity.baseLanguage,
      difficultyLevel: domainDifficultyToPrisma(entity.difficultyLevel),
      title: entity.title,
      description: entity.description,
      coverImageMediaId: entity.coverImageMediaId,
      ownerUserId: entity.ownerUserId,
      ownerSchoolId: entity.ownerSchoolId,
      visibility: domainVisibilityToPrisma(entity.visibility),
      accessTier: domainAccessTierToPrisma(entity.accessTier),
      levelSystem: domainLevelSystemToPrisma(entity.levelSystem),
      gatingMode: domainGatingModeToPrisma(entity.gatingMode),
      reviewRespondWithinHours: entity.reviewRespondWithinHours,
      reviewAutoAcceptAfterHours: entity.reviewAutoAcceptAfterHours,
      reviewTeacherTemplates: entity.reviewTeacherTemplates,
      coverageRecipe: recipeToJson(entity.coverageRecipe),
      learningGoals: entity.learningGoals,
      currentPublishedVersionId: entity.currentPublishedVersionId,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      deletedAt: entity.deletedAt,
      archivedAt: entity.archivedAt,
      maintenanceStatus: domainMaintenanceStatusToPrisma(entity.maintenanceStatus),
      maintenanceSource: domainMaintenanceSourceToPrisma(entity.maintenanceSource),
      maintenanceChangedAt: entity.maintenanceChangedAt,
      ownerSchoolName: entity.ownerSchoolName,
    };
  }

  static toUpdateData(entity: ContainerEntity): ContainerUpdateData {
    return {
      slug: entity.slug,
      containerType: domainContainerTypeToPrisma(entity.containerType),
      baseLanguage: entity.baseLanguage,
      difficultyLevel: domainDifficultyToPrisma(entity.difficultyLevel),
      title: entity.title,
      description: entity.description,
      coverImageMediaId: entity.coverImageMediaId,
      ownerSchoolId: entity.ownerSchoolId,
      visibility: domainVisibilityToPrisma(entity.visibility),
      accessTier: domainAccessTierToPrisma(entity.accessTier),
      levelSystem: domainLevelSystemToPrisma(entity.levelSystem),
      gatingMode: domainGatingModeToPrisma(entity.gatingMode),
      reviewRespondWithinHours: entity.reviewRespondWithinHours,
      reviewAutoAcceptAfterHours: entity.reviewAutoAcceptAfterHours,
      reviewTeacherTemplates: entity.reviewTeacherTemplates,
      coverageRecipe: recipeToJson(entity.coverageRecipe),
      learningGoals: entity.learningGoals,
      currentPublishedVersionId: entity.currentPublishedVersionId,
      updatedAt: entity.updatedAt,
      deletedAt: entity.deletedAt,
      archivedAt: entity.archivedAt,
      maintenanceStatus: domainMaintenanceStatusToPrisma(entity.maintenanceStatus),
      maintenanceSource: domainMaintenanceSourceToPrisma(entity.maintenanceSource),
      maintenanceChangedAt: entity.maintenanceChangedAt,
      ownerSchoolName: entity.ownerSchoolName,
    };
  }
}
