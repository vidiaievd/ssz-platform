import type { AccessibleEntity } from '../types/accessible-entity.js';

/** A container the material stands in, directly or through a module, a rule or a text. */
export interface ContentHolder {
  container: AccessibleEntity;
  /** Every step from the container down to the material is in a published version. */
  live: boolean;
}

export interface IContentHolderLookup {
  /**
   * The live (not deleted) containers that hold this material and belong to the same owner: the
   * same school, or the same author for personal material. Courses first.
   *
   * The owner is the point: placing somebody else's material in one's own course must not open it
   * to that course's readers.
   */
  holdersOf(entity: AccessibleEntity): Promise<ContentHolder[]>;
}

export const CONTENT_HOLDER_LOOKUP = Symbol('IContentHolderLookup');
