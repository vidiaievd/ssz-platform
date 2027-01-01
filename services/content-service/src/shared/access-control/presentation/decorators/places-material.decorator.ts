import { SetMetadata } from '@nestjs/common';
import type { TaggableEntityType } from '../../domain/types/taggable-entity-type.js';

export const PLACED_MATERIAL_KEY = 'PLACED_MATERIAL';

/** What a request puts inside another material, read before validation: nothing is trusted. */
export interface PlacementRequest {
  params: Record<string, unknown>;
  body: Record<string, unknown>;
}

export interface PlacedMaterial {
  type: TaggableEntityType | undefined;
  id: unknown;
}

export type PlacedMaterialReader = (request: PlacementRequest) => PlacedMaterial[];

/** Names the material a route places or links; `PlacementGuard` checks the caller may see it. */
export const PlacesMaterial = (read: PlacedMaterialReader) =>
  SetMetadata<string, PlacedMaterialReader>(PLACED_MATERIAL_KEY, read);
