import type { BaseEvent } from '../base.js';

// ─── Event type constants ─────────────────────────────────────────────────────

export const CONTENT_EVENT_TYPES = {
  // Container (course / module / collection)
  CONTAINER_CREATED: 'content.container.created',
  CONTAINER_UPDATED: 'content.container.updated',
  CONTAINER_PUBLISHED: 'content.container.published',
  CONTAINER_ARCHIVED: 'content.container.archived',
  CONTAINER_DEPRECATED: 'content.container.deprecated',
  CONTAINER_DELETED: 'content.container.deleted',
  // A purged school's exercises and the words of its deleted lists leave learners' review queues
  // (plan 90, Q11).
  SCHOOL_STUDY_RETIRED: 'content.school.study_retired',
  // A closed school's exercises leave learners' review queues until it is restored (plan 90, live
  // check step 7); `resumed` brings back only the cards `paused` took.
  SCHOOL_STUDY_PAUSED: 'content.school.study_paused',
  SCHOOL_STUDY_RESUMED: 'content.school.study_resumed',
  // Lesson
  LESSON_CREATED: 'content.lesson.created',
  LESSON_UPDATED: 'content.lesson.updated',
  LESSON_DELETED: 'content.lesson.deleted',
  LESSON_VARIANT_CREATED: 'content.lesson.variant.created',
  LESSON_VARIANT_PUBLISHED: 'content.lesson.variant.published',
  // Vocabulary
  VOCABULARY_LIST_CREATED: 'content.vocabulary_list.created',
  VOCABULARY_LIST_UPDATED: 'content.vocabulary_list.updated',
  VOCABULARY_LIST_DELETED: 'content.vocabulary_list.deleted',
  VOCABULARY_ITEM_CREATED: 'content.vocabulary_item.created',
  VOCABULARY_ITEM_UPDATED: 'content.vocabulary_item.updated',
  VOCABULARY_ITEM_DELETED: 'content.vocabulary_item.deleted',
  VOCABULARY_TRANSLATION_ADDED: 'content.vocabulary_translation.added',
  // Grammar
  GRAMMAR_RULE_CREATED: 'content.grammar_rule.created',
  GRAMMAR_RULE_UPDATED: 'content.grammar_rule.updated',
  GRAMMAR_RULE_DELETED: 'content.grammar_rule.deleted',
  GRAMMAR_RULE_EXERCISE_POOL_CHANGED: 'content.grammar_rule.exercise_pool.changed',
  // Grammar atom catalogue (plan 101, Р5): the address a course atom goes out under changed
  GRAMMAR_ATOM_ADDRESS_CHANGED: 'content.grammar_atom.address_changed',
  // Exercise
  EXERCISE_CREATED: 'content.exercise.created',
  EXERCISE_UPDATED: 'content.exercise.updated',
  EXERCISE_DELETED: 'content.exercise.deleted',
  EXERCISE_RELEASED: 'content.exercise.released',
  // Tags
  TAG_CREATED: 'content.tag.created',
  TAG_UPDATED: 'content.tag.updated',
  TAG_DELETED: 'content.tag.deleted',
  // Sharing & Entitlements
  CONTENT_SHARED: 'content.shared',
  CONTENT_SHARE_REVOKED: 'content.share.revoked',
  ENTITLEMENT_GRANTED: 'content.entitlement.granted',
  ENTITLEMENT_REVOKED: 'content.entitlement.revoked',
} as const;

// ─── Payload interfaces ───────────────────────────────────────────────────────

export interface ContainerPayload {
  containerId: string;
  ownerUserId: string;
  ownerSchoolId: string | null;
  type: string;
  title: string;
  targetLanguage: string;
  visibility: string;
}

// Dedicated payload for content.container.published — richer than ContainerPayload
// because it records who triggered the publish action and when.
export interface ContainerPublishedPayload {
  containerId: string;
  publishedBy: string;  // userId of the publisher
  publishedAt: string;  // ISO 8601
}

export interface ContainerUpdatedPayload {
  containerId: string;
  updatedFields: string[];
  title?: string;
}

export interface ContainerDeletedPayload {
  containerId: string;
  ownerUserId: string;
  /**
   * Set when a school's purge deletes the container (plan 90, Q11): that school's enrolments and
   * assignments are closed by `school.purged`, without events; the consumer leaves them alone.
   */
  reason?: 'school_purged';
  schoolId?: string;
}

/**
 * Sent by the purge of a school, before its materials are deleted, in chunks (plan 90, Q11).
 * `exerciseIds` — every exercise the school owned, deleted or kept (`obsolete` is read only);
 * `vocabularyItemIds` — the words of the lists being deleted (kept words still render).
 */
export interface SchoolStudyRetiredPayload {
  schoolId: string;
  exerciseIds: string[];
  vocabularyItemIds: string[];
}

/**
 * `content.school.study_paused` — the school was closed: cards on these exercises (and their gaps)
 * are suspended, marked with the school, until `content.school.study_resumed`. Sent in chunks.
 */
export interface SchoolStudyPausedPayload {
  schoolId: string;
  exerciseIds: string[];
}

/** `content.school.study_resumed` — the school was restored: what `paused` suspended comes back. */
export interface SchoolStudyResumedPayload {
  schoolId: string;
}

export interface LessonPayload {
  lessonId: string;
  ownerUserId: string;
  ownerSchoolId: string | null;
  targetLanguage: string;
  visibility: string;
}

export interface LessonUpdatedPayload {
  lessonId: string;
  updatedFields: string[];
}

export interface LessonDeletedPayload {
  lessonId: string;
  ownerUserId: string;
}

export interface LessonVariantPayload {
  variantId: string;
  lessonId: string;
  language: string;
}

export interface VocabularyListPayload {
  listId: string;
  ownerUserId: string;
  ownerSchoolId: string | null;
  targetLanguage: string;
  visibility: string;
  autoAddToSrs: boolean;
}

export interface VocabularyListUpdatedPayload {
  listId: string;
  updatedFields: string[];
}

export interface VocabularyListDeletedPayload {
  listId: string;
  ownerUserId: string;
}

export interface VocabularyItemPayload {
  itemId: string;
  listId: string;
}

export interface VocabularyItemUpdatedPayload {
  itemId: string;
  listId: string;
  updatedFields: string[];
}

export interface VocabularyItemDeletedPayload {
  itemId: string;
  listId: string;
}

export interface VocabularyTranslationAddedPayload {
  itemId: string;
  listId: string;
  language: string;
}

export interface GrammarRulePayload {
  ruleId: string;
  ownerUserId: string;
  ownerSchoolId: string | null;
  targetLanguage: string;
  visibility: string;
}

export interface GrammarRuleUpdatedPayload {
  ruleId: string;
  updatedFields: string[];
}

export interface GrammarRuleDeletedPayload {
  ruleId: string;
  ownerUserId: string;
}

export interface GrammarRuleExercisePoolChangedPayload {
  ruleId: string;
  addedExerciseIds: string[];
  removedExerciseIds: string[];
}

/**
 * - `linked` — a course atom got a catalogue atom: remember `from → to` and move what is kept.
 * - `relinked` — it moved to another catalogue atom: replace the alias, move nothing (Р6).
 * - `unlinked` — the link was taken off (`to: null`): drop the alias, bring back a card the merge hid.
 * - `replaced` — a catalogue atom was replaced by another (Р9): alias and move, and re-point every
 *   alias that led to the old key.
 */
export type GrammarAtomAddressChangeReason = 'linked' | 'relinked' | 'unlinked' | 'replaced';

export interface GrammarAtomAddressChangedPayload {
  /** The id whose new answers go elsewhere: a course atom's uuid, or a replaced catalogue key. */
  from: string;
  /** The catalogue key they go to; `null` when unlinked — the course atom answers for itself again. */
  to: string | null;
  reason: GrammarAtomAddressChangeReason;
  /** ISO 8601. An event older than the alias it would change is not applied: the outbox keeps no order. */
  changedAt: string;
}

export interface ExercisePayload {
  exerciseId: string;
  ownerUserId: string;
  ownerSchoolId: string | null;
  type: string;
}

export interface ExerciseUpdatedPayload {
  exerciseId: string;
  updatedFields: string[];
}

export interface ExerciseDeletedPayload {
  exerciseId: string;
  ownerUserId: string;
}

/**
 * An exercise's edit reached students: its draft was promoted by a container publish.
 *
 * `itemKeys` are the pieces the released document has, spelled as the per-item verdicts
 * spell them (`itemsOf` in `@ssz/shared-kernel/exercise-items`); `null` for a template that
 * grades as a whole. A consumer holding state per item — the scheduler's `EXERCISE_GAP`
 * cards — drops what the list no longer names: the piece was deleted, and nothing will ever
 * rate it again (plan 68, SPEC_data_model §5).
 */
export interface ExerciseReleasedPayload {
  exerciseId: string;
  templateCode: string;
  itemKeys: string[] | null;
}

export interface TagPayload {
  tagId: string;
  name: string;
  category: string;
  scope: string;
  schoolId: string | null;
}

export interface TagUpdatedPayload {
  tagId: string;
  updatedFields: string[];
}

export interface TagDeletedPayload {
  tagId: string;
}

export interface ContentSharedPayload {
  shareId: string;
  entityType: string;
  entityId: string;
  ownerUserId: string;
  targetUserId: string | null;
  targetSchoolId: string | null;
  permission: string;
}

export interface ContentShareRevokedPayload {
  shareId: string;
  entityType: string;
  entityId: string;
}

export interface EntitlementGrantedPayload {
  entitlementId: string;
  userId: string;
  entityType: string;
  entityId: string;
  type: string;
  expiresAt: string | null;
}

export interface EntitlementRevokedPayload {
  entitlementId: string;
  userId: string;
  entityType: string;
  entityId: string;
}

// ─── Typed event interfaces ───────────────────────────────────────────────────

export type ContainerCreatedEvent = BaseEvent<ContainerPayload>;
export type ContainerUpdatedEvent = BaseEvent<ContainerUpdatedPayload>;
export type ContainerPublishedEvent = BaseEvent<ContainerPublishedPayload>;
export type ContainerArchivedEvent = BaseEvent<ContainerPayload>;
export type ContainerDeprecatedEvent = BaseEvent<ContainerPayload>;
export type ContainerDeletedEvent = BaseEvent<ContainerDeletedPayload>;
export type SchoolStudyRetiredEvent = BaseEvent<SchoolStudyRetiredPayload>;
export type SchoolStudyPausedEvent = BaseEvent<SchoolStudyPausedPayload>;
export type SchoolStudyResumedEvent = BaseEvent<SchoolStudyResumedPayload>;

export type LessonCreatedEvent = BaseEvent<LessonPayload>;
export type LessonUpdatedEvent = BaseEvent<LessonUpdatedPayload>;
export type LessonDeletedEvent = BaseEvent<LessonDeletedPayload>;
export type LessonVariantCreatedEvent = BaseEvent<LessonVariantPayload>;
export type LessonVariantPublishedEvent = BaseEvent<LessonVariantPayload>;

export type VocabularyListCreatedEvent = BaseEvent<VocabularyListPayload>;
export type VocabularyListUpdatedEvent = BaseEvent<VocabularyListUpdatedPayload>;
export type VocabularyListDeletedEvent = BaseEvent<VocabularyListDeletedPayload>;
export type VocabularyItemCreatedEvent = BaseEvent<VocabularyItemPayload>;
export type VocabularyItemUpdatedEvent = BaseEvent<VocabularyItemUpdatedPayload>;
export type VocabularyItemDeletedEvent = BaseEvent<VocabularyItemDeletedPayload>;
export type VocabularyTranslationAddedEvent = BaseEvent<VocabularyTranslationAddedPayload>;

export type GrammarRuleCreatedEvent = BaseEvent<GrammarRulePayload>;
export type GrammarRuleUpdatedEvent = BaseEvent<GrammarRuleUpdatedPayload>;
export type GrammarRuleDeletedEvent = BaseEvent<GrammarRuleDeletedPayload>;
export type GrammarRuleExercisePoolChangedEvent = BaseEvent<GrammarRuleExercisePoolChangedPayload>;

export type ExerciseCreatedEvent = BaseEvent<ExercisePayload>;
export type ExerciseUpdatedEvent = BaseEvent<ExerciseUpdatedPayload>;
export type ExerciseDeletedEvent = BaseEvent<ExerciseDeletedPayload>;
export type ExerciseReleasedEvent = BaseEvent<ExerciseReleasedPayload>;

export type TagCreatedEvent = BaseEvent<TagPayload>;
export type TagUpdatedEvent = BaseEvent<TagUpdatedPayload>;
export type TagDeletedEvent = BaseEvent<TagDeletedPayload>;

export type ContentSharedEvent = BaseEvent<ContentSharedPayload>;
export type ContentShareRevokedEvent = BaseEvent<ContentShareRevokedPayload>;
export type EntitlementGrantedEvent = BaseEvent<EntitlementGrantedPayload>;
export type EntitlementRevokedEvent = BaseEvent<EntitlementRevokedPayload>;
export type GrammarAtomAddressChangedEvent = BaseEvent<GrammarAtomAddressChangedPayload>;
