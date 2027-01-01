import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { AccessTier } from '../../../../modules/container/domain/value-objects/access-tier.vo.js';
import type { Visibility } from '../../../../modules/container/domain/value-objects/visibility.vo.js';
import type {
  ContentHolder,
  IContentHolderLookup,
} from '../../domain/ports/content-holder-lookup.port.js';
import { TaggableEntityType } from '../../domain/types/taggable-entity-type.js';
import type { AccessibleEntity } from '../../domain/types/accessible-entity.js';

/** Material stands in one or two courses; the cap only bounds a pathological one. */
const MAX_HOLDERS = 50;

interface HolderRow {
  id: string;
  title: string;
  owner_user_id: string;
  owner_school_id: string | null;
  /** The database labels are the domain enums' own values. */
  visibility: Visibility;
  access_tier: AccessTier;
  live: boolean;
}

@Injectable()
export class PrismaContentHolderLookup implements IContentHolderLookup {
  constructor(private readonly prisma: PrismaService) {}

  async holdersOf(entity: AccessibleEntity): Promise<ContentHolder[]> {
    const sameOwner =
      entity.ownerSchoolId === null
        ? Prisma.sql`c.owner_user_id = ${entity.ownerUserId}::uuid`
        : Prisma.sql`c.owner_school_id = ${entity.ownerSchoolId}::uuid`;

    // `entry` — the material itself and, for an exercise, what it is practised from: an exercise
    // may stand in no module of its own and still be reached through a rule, a text or a word.
    // `climb` — the containers above, to the top; UNION drops repeats, so a cycle ends.
    const rows = await this.prisma.$queryRaw<HolderRow[]>`
      WITH RECURSIVE entry (item_type, item_id, live) AS (
        SELECT ${entity.entityType}::text, ${entity.id}::uuid, true
        ${entity.entityType === TaggableEntityType.EXERCISE ? practisedFrom(entity.id) : Prisma.empty}
      ),
      climb (container_id, live) AS (
        SELECT c.id, e.live AND c.current_published_version_id IS NOT DISTINCT FROM v.id
          FROM entry e
          JOIN container_items i ON i.item_type = e.item_type::container_item_type AND i.item_id = e.item_id
          JOIN container_versions v ON v.id = i.container_version_id
          JOIN containers c ON c.id = v.container_id AND c.deleted_at IS NULL
         WHERE v.status = 'draft' OR v.id = c.current_published_version_id
        UNION
        SELECT c.id, b.live AND c.current_published_version_id IS NOT DISTINCT FROM v.id
          FROM climb b
          JOIN container_items i ON i.item_type = 'container' AND i.item_id = b.container_id
          JOIN container_versions v ON v.id = i.container_version_id
          JOIN containers c ON c.id = v.container_id AND c.deleted_at IS NULL
         WHERE v.status = 'draft' OR v.id = c.current_published_version_id
      )
      SELECT c.id, c.title, c.owner_user_id, c.owner_school_id, c.visibility::text AS visibility,
             c.access_tier::text AS access_tier, bool_or(b.live) AS live
        FROM climb b
        JOIN containers c ON c.id = b.container_id
       WHERE ${sameOwner}
       GROUP BY c.id
       ORDER BY (c.container_type = 'course') DESC, c.id
       LIMIT ${MAX_HOLDERS}`;

    return rows.map((row) => ({
      live: row.live,
      container: {
        id: row.id,
        entityType: TaggableEntityType.CONTAINER,
        ownerUserId: row.owner_user_id,
        ownerSchoolId: row.owner_school_id,
        visibility: row.visibility,
        deletedAt: null,
        accessTier: row.access_tier,
        title: row.title,
      },
    }));
  }
}

/** The rules, texts and word lists an exercise practises, as more entries of `entry`. */
function practisedFrom(exerciseId: string): Prisma.Sql {
  return Prisma.sql`
        UNION
        SELECT 'grammar_rule', g.id, true
          FROM grammar_rule_exercise_pool p
          JOIN grammar_rules g ON g.id = p.grammar_rule_id AND g.deleted_at IS NULL
         WHERE p.exercise_id = ${exerciseId}::uuid
        UNION
        SELECT 'lesson', l.id, lv.status = 'published'
          FROM (SELECT lesson_content_variant_id AS variant_id FROM lesson_listening_stages
                 WHERE exercise_id = ${exerciseId}::uuid
                UNION
                SELECT lesson_content_variant_id FROM lesson_video_questions
                 WHERE exercise_id = ${exerciseId}::uuid) s
          JOIN lesson_content_variants lv ON lv.id = s.variant_id AND lv.deleted_at IS NULL
          JOIN lessons l ON l.id = lv.lesson_id AND l.deleted_at IS NULL
        UNION
        SELECT r.source_type::text, r.source_id, true
          FROM content_relations r
         WHERE r.target_type = 'exercise' AND r.target_id = ${exerciseId}::uuid
           AND r.relation_kind = 'practiced_by'
           AND r.source_type IN ('lesson', 'grammar_rule', 'vocabulary_list')
        UNION
        SELECT 'vocabulary_list', w.vocabulary_list_id, true
          FROM content_relations r
          JOIN vocabulary_items w ON w.id = r.source_id AND w.deleted_at IS NULL
         WHERE r.target_type = 'exercise' AND r.target_id = ${exerciseId}::uuid
           AND r.relation_kind = 'practiced_by' AND r.source_type = 'vocabulary_item'`;
}
