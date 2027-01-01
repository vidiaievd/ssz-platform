import type { SharePermission } from '../../../../modules/content-share/domain/value-objects/share-permission.vo.js';
import type { TaggableEntityType } from '../types/taggable-entity-type.js';

export interface IContentShareLookup {
  /** What a live share (not revoked, not expired) gives this user on the entity, or `null`. */
  activePermission(
    entityType: TaggableEntityType,
    entityId: string,
    userId: string,
  ): Promise<SharePermission | null>;
  /** An EDIT share on any live container of this school: an outside co-author of its course. */
  hasEditShareInSchool(userId: string, schoolId: string): Promise<boolean>;
}

export const CONTENT_SHARE_LOOKUP = Symbol('IContentShareLookup');
