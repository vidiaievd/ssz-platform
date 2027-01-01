import type { Result } from '../../kernel/result.js';
import type { ContentRef, ContentType } from '../../../shared/domain/value-objects/content-ref.js';

export class ContentClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'ContentClientError';
  }
}

export interface ContentMetadata {
  id: string;
  type: ContentType;
  title: string;
  targetLanguage?: string;
  estimatedMinutes?: number;
}

// Who a course belongs to. Read at enrolment to break ties when the learner's own
// workspace is not obvious — a learner who studies both at a school and with a private
// tutor sits in two of them (plan 59 §4, KPI).
export interface ContainerOwnerRef {
  ownerUserId: string;
  ownerSchoolId: string | null;
}

export interface VisibilityResult {
  isVisible: boolean;
  reason?: string;
  /** What the content is called; absent from an older content-service. */
  title?: string | null;
}

export type AccessTier =
  | 'PUBLIC_FREE'
  | 'FREE_WITHIN_SCHOOL'
  | 'PUBLIC_PAID'
  | 'ENTITLEMENT_REQUIRED'
  | 'ASSIGNED_ONLY';

/**
 * Whether a course is still looked after (content-service, plan 90, Q5). An `obsolete`
 * course takes no new enrolments; its learners carry on.
 */
export type CourseMaintenanceStatus = 'maintained' | 'unmaintained' | 'obsolete';

/** What enrolling in a container depends on, as content-service tells it. */
export interface ContainerAccessTerms {
  accessTier: AccessTier;
  maintenanceStatus: CourseMaintenanceStatus;
}

// Mirrors content-service's RelatableEntityType/RelationKind wire values
// exactly (plan 21 §1) — lowercase, snake_case, as sent/received over HTTP.
export type RelatableEntityType =
  | 'container'
  | 'lesson'
  | 'vocabulary_list'
  | 'vocabulary_item'
  | 'grammar_rule'
  | 'exercise'
  | 'can_do_descriptor';

export type RelationKind = 'introduces' | 'features' | 'practiced_by' | 'prerequisite' | 'related' | 'targets';

export interface ContentRelationRef {
  id: string;
  sourceType: RelatableEntityType;
  sourceId: string;
  targetType: RelatableEntityType;
  targetId: string;
  relationKind: RelationKind;
}

export interface ModuleReaderStructureItemRef {
  id: string;
  ref: ContentRef;
  /** The author's title; `null` for an untitled exercise (plan 91, 1.8-72). */
  title: string | null;
  /** The exercise's template, for clients to name an untitled one; `null` for other items. */
  templateCode: string | null;
  position: number;
  lessonKind: string | null;
  durationMinutes: number | null;
  xpReward: number | null;
}

export interface ModuleReaderStructureSectionRef {
  id: string;
  title: string;
  position: number;
  items: ModuleReaderStructureItemRef[];
}

export interface ModuleReaderStructureRef {
  moduleId: string;
  moduleTitle: string | null;
  sections: ModuleReaderStructureSectionRef[];
  ungroupedItems: ModuleReaderStructureItemRef[];
}

// A course leaf item enriched with its sub-lesson (module) attribution and
// required flag — drives per-sub-lesson completion and sequential gating.
export interface CourseLeafItemRef {
  ref: ContentRef;
  // Nearest top-level MODULE ancestor under the course; null when the leaf sits
  // directly under the course.
  moduleId: string | null;
  isRequired: boolean;
}

export const CONTENT_CLIENT = Symbol('IContentClient');

export interface IContentClient {
  getContentMetadata(
    ref: ContentRef,
  ): Promise<Result<ContentMetadata, ContentClientError>>;

  checkVisibilityForUser(
    ref: ContentRef,
    userId: string,
  ): Promise<Result<VisibilityResult, ContentClientError>>;

  // Access tier and maintenance status of a container.
  // Calls GET /api/v1/internal/containers/{id}/access-tier on Content Service.
  getAccessTier(
    containerId: string,
  ): Promise<Result<ContainerAccessTerms, ContentClientError>>;

  // Owner of a container — the author and, when there is one, their school.
  // Calls GET /api/v1/internal/containers/{id}/directory on Content Service.
  getContainerOwner(
    containerId: string,
  ): Promise<Result<ContainerOwnerRef, ContentClientError>>;

  // Returns all leaf content refs in a container (for completion tracking).
  // Leaf items are: LESSON, VOCABULARY_LIST, GRAMMAR_RULE, EXERCISE.
  getContainerLeafItems(
    containerId: string,
  ): Promise<Result<ContentRef[], ContentClientError>>;

  // Same leaf items as getContainerLeafItems, enriched with each leaf's
  // sub-lesson (module) attribution and required flag — used to compute
  // per-sub-lesson progress and sequential-unlock statuses.
  getCourseLeafItems(
    courseId: string,
  ): Promise<Result<CourseLeafItemRef[], ContentClientError>>;

  // Returns vocabulary item IDs for a list. Used by BulkIntroduceFromVocabularyListHandler.
  // Calls GET /api/internal/vocabulary-lists/{listId}/items on Content Service.
  getVocabularyListItems(
    listId: string,
  ): Promise<Result<string[], ContentClientError>>;

  // Returns whether a vocabulary list has auto_add_to_srs = true.
  // Calls GET /api/internal/vocabulary-lists/{listId} on Content Service.
  getVocabularyListAutoAddToSrs(
    listId: string,
  ): Promise<Result<boolean, ContentClientError>>;

  // ContentRelation graph traversal (plan 21 §1/§2.1), forward direction:
  // "what does this atom introduce/feature/etc." Used by mastery roll-ups.
  getRelationsBySource(
    sourceType: RelatableEntityType,
    sourceId: string,
    relationKind?: RelationKind,
  ): Promise<Result<ContentRelationRef[], ContentClientError>>;

  // Reverse direction: "which atoms point at this one" — e.g. "which texts
  // use this word", or fan-out from an EXERCISE to the atoms it practices.
  getRelationsByTarget(
    targetType: RelatableEntityType,
    targetId: string,
    relationKind?: RelationKind,
  ): Promise<Result<ContentRelationRef[], ContentClientError>>;

  // A grammar rule's atoms and the exercises of its pool — what rule mastery is derived
  // from (plan 21 §2.2; plan 91, 1.8-211).
  getGrammarRulePool(
    ruleId: string,
  ): Promise<Result<GrammarRulePoolRef, ContentClientError>>;

  // Batch-fetch can-do descriptors by IDs to resolve their skills
  // (for the mastery-by-skill breakdown — plan 23 B5.1).
  getCanDoDescriptorsByIds(
    ids: string[],
  ): Promise<Result<CanDoDescriptorRef[], ContentClientError>>;

  // Ordered sections → items tree for a module's published version, used by
  // GetUnitContentsHandler to build the reader sidebar (plan 29 BE3.1).
  getModuleReaderStructure(
    moduleId: string,
  ): Promise<Result<ModuleReaderStructureRef, ContentClientError>>;

  // Batch-fetch vocabulary items resolved for display (translation-fallback
  // applied server-side). Used to enrich VOCABULARY_WORD review cards, which
  // carry only the item id, with the word text a trainer needs to render.
  getVocabularyItemsForDisplay(
    itemIds: string[],
    translationLanguage: string,
    options?: { includeExamples?: boolean; examplesLimit?: number },
  ): Promise<Result<VocabularyItemDisplayRef[], ContentClientError>>;

  // Atoms by address (plan 63 phase 6). A review card holds an atom id and nothing
  // else, and which SRS track it charges is a fact only Content Service has. Addresses
  // that resolve to nothing are absent from the answer, not an error — a retired atom
  // is an ordinary thing for a learner's card to point at.
  describeAtoms(
    refs: Array<{ atomType: string; atomId: string }>,
  ): Promise<Result<AtomDescriptorRef[], ContentClientError>>;

  // The atoms a container's published version teaches or practises (plan 63 phase 4.2),
  // trimmed to what "which rules has this learner reached" needs (plan 85, step 1).
  // Calls GET /api/v1/internal/containers/{id}/atom-coverage on Content Service.
  getContainerAtomCoverage(
    containerId: string,
  ): Promise<Result<ContainerAtomCoverageRef, ContentClientError>>;

  // The platform's grammar catalogue as ids and levels (plan 105, step 1). Empty for a language
  // that has no catalogue. Calls GET /api/v1/internal/grammar-catalog on Content Service.
  getGrammarCatalogAtoms(
    language: string,
  ): Promise<Result<GrammarCatalogAtomRef[], ContentClientError>>;

  // The language and level of words by item id (plan 105, step 1), any number of them. A word of
  // a personal list and an unknown id are absent from the answer.
  getWordLevels(itemIds: string[]): Promise<Result<WordLevelRef[], ContentClientError>>;
}

export interface GrammarCatalogAtomRef {
  /** `nb:passive.s-form`. */
  atomId: string;
  level: string;
}

export interface WordLevelRef {
  itemId: string;
  language: string;
  /** Of the word's list: a word has no level of its own. */
  level: string;
}

export interface GrammarRulePoolRef {
  exerciseIds: string[];
  /** The rule's living atoms under their public ids; empty for a rule without atoms. */
  atoms: Array<{
    atomId: string;
    /** Whether an exercise of this pool addresses the atom. */
    inPool: boolean;
  }>;
}

/** Mirrors content-service's internal atom-coverage answer, trimmed. */
export interface ContainerAtomCoverageRef {
  /** False when the container has no published version — not a container teaching nothing. */
  available: boolean;
  atoms: Array<{
    atomType: string;
    atomId: string;
    /** The rule a grammar atom belongs to; null for a word. */
    parentId: string | null;
    /** Empty for an atom this scope only practises, introduced somewhere else. */
    introducedBy: string[];
  }>;
}

/** Mirrors content-service's AtomDescriptor over the wire. */
export interface AtomDescriptorRef {
  atomType: string;
  atomId: string;
  title: string;
  /** 'lexis' | 'grammar'; null for an atom kind that has no track of its own. */
  track: string | null;
  parentId: string | null;
}

// Mirrors content-service's VocabularyItemDisplayResult over the wire.
export interface VocabularyItemDisplayRef {
  itemId: string;
  listId: string;
  word: string;
  partOfSpeech: string | null;
  ipaTranscription: string | null;
  pronunciationAudioMediaId: string | null;
  translation: {
    language: string;
    primaryTranslation: string;
    alternativeTranslations: string[];
    definition: string | null;
    usageNotes: string | null;
    fallbackUsed: boolean;
  } | null;
  immersionMode: boolean;
  examples: Array<{
    id: string;
    exampleText: string;
    audioMediaId: string | null;
    translation: { translatedText: string } | null;
  }>;
}

export interface CanDoDescriptorRef {
  id: string;
  cefrLevel: string;
  skill: string;
}
