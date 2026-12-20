import { randomUUID } from 'crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root.base.js';
import { Result } from '../../../../shared/kernel/result.js';
import { ContainerType } from '../value-objects/container-type.vo.js';
import { DifficultyLevel } from '../value-objects/difficulty-level.vo.js';
import { Visibility, getValidVisibilities } from '../value-objects/visibility.vo.js';
import { AccessTier } from '../value-objects/access-tier.vo.js';
import { LevelSystem } from '../value-objects/level-system.vo.js';
import { GatingMode } from '../value-objects/gating-mode.vo.js';
import { MaintenanceSource, MaintenanceStatus } from '../value-objects/maintenance-status.vo.js';
import { ContainerDomainError } from '../exceptions/container-domain.exceptions.js';
import { ContainerCreatedEvent } from '../events/container-created.event.js';
import { ContainerUpdatedEvent } from '../events/container-updated.event.js';
import { ContainerDeletedEvent } from '../events/container-deleted.event.js';
import { CourseArchivedEvent } from '../events/course-archived.event.js';
import { CourseRestoredEvent } from '../events/course-restored.event.js';
import { readRecipe, type Recipe } from '@ssz/shared-kernel/skills';
import { DEFAULT_EXPLANATION_LANGUAGE, isExplanationLanguage } from '@ssz/contracts';

interface ContainerProps {
  slug: string | null;
  containerType: ContainerType;
  targetLanguage: string;
  /** The language the course is explained in (plan 100, Р2) — not the one it teaches. */
  baseLanguage: string;
  difficultyLevel: DifficultyLevel;
  title: string;
  description: string | null;
  coverImageMediaId: string | null;
  ownerUserId: string;
  ownerSchoolId: string | null;
  visibility: Visibility;
  accessTier: AccessTier;
  levelSystem: LevelSystem;
  gatingMode: GatingMode;
  /** Null: this course makes no promise of its own — the school's stands (§44.12). */
  reviewRespondWithinHours: number | null;
  /** Null: the school's auto-accept term applies (plan 80). */
  reviewAutoAcceptAfterHours: number | null;
  /** Template codes whose work a sampling school always sends to a teacher (plan 80, Q4). */
  reviewTeacherTemplates: string[];
  /** Null: the workspace's recipe stands. An empty recipe opts out of it (plan 64, O). */
  coverageRecipe: Recipe | null;
  /** Only meaningful on a module. Empty: the author has not written any (plan 39, B5). */
  learningGoals: string[];
  currentPublishedVersionId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  archivedAt: Date | null;
  maintenanceStatus: MaintenanceStatus;
  /** Null until the status is changed for the first time. */
  maintenanceSource: MaintenanceSource | null;
  maintenanceChangedAt: Date | null;
  /** The owning school's name, kept once the school closes — the byline outlives it. */
  ownerSchoolName: string | null;
}

export interface CreateContainerProps {
  containerType: ContainerType;
  targetLanguage: string;
  /**
   * Required on a course. A module or a collection without one takes the platform's default:
   * the client that creates a module inside a course passes the course's (plan 100, step 1).
   */
  baseLanguage?: string;
  difficultyLevel: DifficultyLevel;
  title: string;
  description?: string;
  coverImageMediaId?: string;
  ownerUserId: string;
  ownerSchoolId?: string;
  visibility: Visibility;
  accessTier: AccessTier;
  levelSystem?: LevelSystem;
  gatingMode?: GatingMode;
}

export interface UpdateContainerProps {
  /** Changes the default for new material only — written exercises keep theirs (Р3). */
  baseLanguage?: string;
  title?: string;
  description?: string | null;
  difficultyLevel?: DifficultyLevel;
  coverImageMediaId?: string | null;
  visibility?: Visibility;
  accessTier?: AccessTier;
  levelSystem?: LevelSystem;
  gatingMode?: GatingMode;
  learningGoals?: string[];
}

export class ContainerEntity extends AggregateRoot {
  private constructor(
    id: string,
    private props: ContainerProps,
  ) {
    super(id);
  }

  // ── Getters ──────────────────────────────────────────────────────────────

  get slug(): string | null {
    return this.props.slug;
  }
  get containerType(): ContainerType {
    return this.props.containerType;
  }
  get targetLanguage(): string {
    return this.props.targetLanguage;
  }
  get baseLanguage(): string {
    return this.props.baseLanguage;
  }
  get difficultyLevel(): DifficultyLevel {
    return this.props.difficultyLevel;
  }
  get title(): string {
    return this.props.title;
  }
  get description(): string | null {
    return this.props.description;
  }
  get coverImageMediaId(): string | null {
    return this.props.coverImageMediaId;
  }
  get ownerUserId(): string {
    return this.props.ownerUserId;
  }
  get ownerSchoolId(): string | null {
    return this.props.ownerSchoolId;
  }
  get visibility(): Visibility {
    return this.props.visibility;
  }
  get accessTier(): AccessTier {
    return this.props.accessTier;
  }
  get levelSystem(): LevelSystem {
    return this.props.levelSystem;
  }
  get gatingMode(): GatingMode {
    return this.props.gatingMode;
  }
  get reviewRespondWithinHours(): number | null {
    return this.props.reviewRespondWithinHours;
  }
  get reviewAutoAcceptAfterHours(): number | null {
    return this.props.reviewAutoAcceptAfterHours;
  }
  get reviewTeacherTemplates(): string[] {
    return [...this.props.reviewTeacherTemplates];
  }
  get coverageRecipe(): Recipe | null {
    return this.props.coverageRecipe;
  }
  get learningGoals(): string[] {
    return [...this.props.learningGoals];
  }
  get currentPublishedVersionId(): string | null {
    return this.props.currentPublishedVersionId;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }
  get archivedAt(): Date | null {
    return this.props.archivedAt;
  }
  get maintenanceStatus(): MaintenanceStatus {
    return this.props.maintenanceStatus;
  }
  get maintenanceSource(): MaintenanceSource | null {
    return this.props.maintenanceSource;
  }
  get maintenanceChangedAt(): Date | null {
    return this.props.maintenanceChangedAt;
  }
  get ownerSchoolName(): string | null {
    return this.props.ownerSchoolName;
  }
  /** Out of the catalogue and closed to new enrolments; current learners carry on. */
  get isObsolete(): boolean {
    return this.props.maintenanceStatus === MaintenanceStatus.OBSOLETE;
  }
  /**
   * Whether a visitor who has not signed in may read this container (plan 91, 1.8-156):
   * public, published, and neither deleted, archived nor obsolete. The public site's
   * catalogue and course card answer only what passes this rule.
   */
  get isOpenToAnonymous(): boolean {
    return (
      this.props.visibility === Visibility.PUBLIC &&
      this.props.currentPublishedVersionId !== null &&
      this.props.deletedAt === null &&
      this.props.archivedAt === null &&
      !this.isObsolete
    );
  }

  // ── Factory ───────────────────────────────────────────────────────────────

  static create(
    p: CreateContainerProps,
    id?: string,
  ): Result<ContainerEntity, ContainerDomainError> {
    const validVisibilities = getValidVisibilities(!!p.ownerSchoolId);
    if (!validVisibilities.includes(p.visibility)) {
      return Result.fail(ContainerDomainError.INVALID_VISIBILITY_FOR_OWNER_TYPE);
    }
    if (p.baseLanguage === undefined && p.containerType === ContainerType.COURSE) {
      return Result.fail(ContainerDomainError.BASE_LANGUAGE_REQUIRED);
    }
    if (p.baseLanguage !== undefined && !isExplanationLanguage(p.baseLanguage)) {
      return Result.fail(ContainerDomainError.INVALID_BASE_LANGUAGE);
    }

    const now = new Date();
    const entity = new ContainerEntity(id ?? randomUUID(), {
      slug: null,
      containerType: p.containerType,
      targetLanguage: p.targetLanguage,
      baseLanguage: p.baseLanguage ?? DEFAULT_EXPLANATION_LANGUAGE,
      difficultyLevel: p.difficultyLevel,
      title: p.title,
      description: p.description ?? null,
      coverImageMediaId: p.coverImageMediaId ?? null,
      ownerUserId: p.ownerUserId,
      ownerSchoolId: p.ownerSchoolId ?? null,
      visibility: p.visibility,
      accessTier: p.accessTier,
      levelSystem: p.levelSystem ?? LevelSystem.CEFR,
      gatingMode: p.gatingMode ?? GatingMode.OPEN,
      // A new course inherits, always: overriding is a decision somebody makes later.
      reviewRespondWithinHours: null,
      reviewAutoAcceptAfterHours: null,
      reviewTeacherTemplates: [],
      coverageRecipe: null,
      learningGoals: [],
      currentPublishedVersionId: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      archivedAt: null,
      maintenanceStatus: MaintenanceStatus.MAINTAINED,
      maintenanceSource: null,
      maintenanceChangedAt: null,
      ownerSchoolName: null,
    });

    entity.addDomainEvent(
      new ContainerCreatedEvent({
        containerId: entity.id,
        containerType: p.containerType,
        title: p.title,
        ownerUserId: p.ownerUserId,
        ownerSchoolId: p.ownerSchoolId ?? null,
        visibility: p.visibility,
        targetLanguage: p.targetLanguage,
      }),
    );

    return Result.ok(entity);
  }

  // Reconstitute from persistence — no domain events raised.
  static reconstitute(id: string, props: ContainerProps): ContainerEntity {
    return new ContainerEntity(id, props);
  }

  // ── Mutations ─────────────────────────────────────────────────────────────

  update(changes: UpdateContainerProps): Result<void, ContainerDomainError> {
    if (this.props.deletedAt !== null) {
      return Result.fail(ContainerDomainError.CONTAINER_ALREADY_DELETED);
    }

    if (changes.visibility !== undefined) {
      const validVisibilities = getValidVisibilities(!!this.props.ownerSchoolId);
      if (!validVisibilities.includes(changes.visibility)) {
        return Result.fail(ContainerDomainError.INVALID_VISIBILITY_FOR_OWNER_TYPE);
      }
    }

    if (changes.baseLanguage !== undefined && !isExplanationLanguage(changes.baseLanguage)) {
      return Result.fail(ContainerDomainError.INVALID_BASE_LANGUAGE);
    }

    const updatedFields: string[] = [];

    if (changes.baseLanguage !== undefined && changes.baseLanguage !== this.props.baseLanguage) {
      this.props.baseLanguage = changes.baseLanguage;
      updatedFields.push('baseLanguage');
    }
    if (changes.title !== undefined && changes.title !== this.props.title) {
      this.props.title = changes.title;
      updatedFields.push('title');
    }
    if ('description' in changes && changes.description !== this.props.description) {
      this.props.description = changes.description ?? null;
      updatedFields.push('description');
    }
    if (
      changes.difficultyLevel !== undefined &&
      changes.difficultyLevel !== this.props.difficultyLevel
    ) {
      this.props.difficultyLevel = changes.difficultyLevel;
      updatedFields.push('difficultyLevel');
    }
    if (
      'coverImageMediaId' in changes &&
      changes.coverImageMediaId !== this.props.coverImageMediaId
    ) {
      this.props.coverImageMediaId = changes.coverImageMediaId ?? null;
      updatedFields.push('coverImageMediaId');
    }
    if (changes.visibility !== undefined && changes.visibility !== this.props.visibility) {
      this.props.visibility = changes.visibility;
      updatedFields.push('visibility');
    }
    if (changes.accessTier !== undefined && changes.accessTier !== this.props.accessTier) {
      this.props.accessTier = changes.accessTier;
      updatedFields.push('accessTier');
    }
    if (changes.levelSystem !== undefined && changes.levelSystem !== this.props.levelSystem) {
      this.props.levelSystem = changes.levelSystem;
      updatedFields.push('levelSystem');
    }
    if (changes.gatingMode !== undefined && changes.gatingMode !== this.props.gatingMode) {
      this.props.gatingMode = changes.gatingMode;
      updatedFields.push('gatingMode');
    }
    if (changes.learningGoals !== undefined) {
      const goals = normalizeLearningGoals(changes.learningGoals);
      if (!sameGoals(goals, this.props.learningGoals)) {
        this.props.learningGoals = goals;
        updatedFields.push('learningGoals');
      }
    }

    if (updatedFields.length > 0) {
      this.props.updatedAt = new Date();
      this.addDomainEvent(
        new ContainerUpdatedEvent({
          containerId: this.id,
          updatedFields,
          ...(updatedFields.includes('title') ? { title: this.props.title } : {}),
        }),
      );
    }

    return Result.ok();
  }

  /**
   * Promises a faster answer than the school does, or gives the promise back.
   *
   * `null` is a value here rather than "unchanged": returning to the school's promise is
   * the thing an author most often wants after trying a tighter one, and a route that
   * could not express it would leave them typing the school's number back in by hand —
   * where it would then stop following the school if the school ever moved it.
   */
  setReviewRespondWithinHours(hours: number | null): Result<void, ContainerDomainError> {
    if (hours !== null && (!Number.isInteger(hours) || hours < 1 || hours > 720)) {
      return Result.fail(ContainerDomainError.INVALID_REVIEW_RESPONSE_TIME);
    }

    if (hours === this.props.reviewRespondWithinHours) return Result.ok();

    this.props.reviewRespondWithinHours = hours;
    this.props.updatedAt = new Date();
    this.addDomainEvent(
      new ContainerUpdatedEvent({
        containerId: this.id,
        updatedFields: ['reviewRespondWithinHours'],
      }),
    );

    return Result.ok();
  }

  /**
   * The course's part of the school's review policy (plan 80): its own auto-accept term,
   * or null to follow the school's, and the templates that always go to a teacher.
   *
   * Whether the codes name real templates is the handler's question — the entity does not
   * see the catalogue; it keeps them sorted and unique so the same set reads the same.
   */
  setReviewAiPolicy(
    autoAcceptAfterHours: number | null,
    teacherTemplates: string[],
  ): Result<void, ContainerDomainError> {
    if (
      autoAcceptAfterHours !== null &&
      (!Number.isInteger(autoAcceptAfterHours) || autoAcceptAfterHours < 1 || autoAcceptAfterHours > 720)
    ) {
      return Result.fail(ContainerDomainError.INVALID_REVIEW_AI_POLICY);
    }
    const templates = [...new Set(teacherTemplates)].sort();

    if (
      autoAcceptAfterHours === this.props.reviewAutoAcceptAfterHours &&
      templates.join() === this.props.reviewTeacherTemplates.join()
    ) {
      return Result.ok();
    }

    this.props.reviewAutoAcceptAfterHours = autoAcceptAfterHours;
    this.props.reviewTeacherTemplates = templates;
    this.props.updatedAt = new Date();
    this.addDomainEvent(
      new ContainerUpdatedEvent({
        containerId: this.id,
        updatedFields: ['reviewAutoAcceptAfterHours', 'reviewTeacherTemplates'],
      }),
    );

    return Result.ok();
  }

  /**
   * Departs from the workspace's recipe, or goes back to it.
   *
   * The same three states as the response promise above, for the same reason: `null`
   * follows the workspace and keeps following it when the workspace changes its mind,
   * while an empty recipe is a course that has deliberately opted out. Copying the
   * workspace's rules in by hand would be a fourth state — "agrees today" — that nobody
   * could tell apart from the first.
   */
  setCoverageRecipe(value: unknown): Result<void, ContainerDomainError> {
    let recipe: Recipe | null = null;
    if (value !== null) {
      recipe = readRecipe(value);
      if (!recipe) return Result.fail(ContainerDomainError.INVALID_COVERAGE_RECIPE);
    }

    this.props.coverageRecipe = recipe;
    this.props.updatedAt = new Date();
    this.addDomainEvent(
      new ContainerUpdatedEvent({
        containerId: this.id,
        updatedFields: ['coverageRecipe'],
      }),
    );

    return Result.ok();
  }

  /**
   * The author's own say on whether the course is still looked after (plan 90, Q5).
   *
   * Any status may follow any other — an author can retire a course straight to obsolete
   * and bring it back. Choosing the status the course already has is not a no-op when the
   * school set it: the author's hand takes the status over, so the school's restore will
   * no longer undo it. Only a course carries the status; a module's learners hold it
   * through the course it sits in. Answers whether anything changed.
   */
  setMaintenanceByAuthor(status: MaintenanceStatus): Result<boolean, ContainerDomainError> {
    if (this.props.deletedAt !== null) {
      return Result.fail(ContainerDomainError.CONTAINER_ALREADY_DELETED);
    }
    if (this.props.containerType !== ContainerType.COURSE) {
      return Result.fail(ContainerDomainError.MAINTENANCE_ONLY_FOR_COURSES);
    }
    if (!Object.values(MaintenanceStatus).includes(status)) {
      return Result.fail(ContainerDomainError.INVALID_MAINTENANCE_STATUS);
    }

    const unchanged =
      status === this.props.maintenanceStatus &&
      (this.props.maintenanceSource === MaintenanceSource.AUTHOR ||
        // Never touched: `maintained` by default is already the author's.
        (this.props.maintenanceSource === null && status === MaintenanceStatus.MAINTAINED));
    if (unchanged) return Result.ok(false);

    const now = new Date();
    this.props.maintenanceStatus = status;
    this.props.maintenanceSource = MaintenanceSource.AUTHOR;
    this.props.maintenanceChangedAt = now;
    this.props.updatedAt = now;
    this.addDomainEvent(
      new ContainerUpdatedEvent({
        containerId: this.id,
        updatedFields: ['maintenanceStatus'],
      }),
    );

    return Result.ok(true);
  }

  softDelete(): Result<void, ContainerDomainError> {
    if (this.props.deletedAt !== null) {
      return Result.fail(ContainerDomainError.CONTAINER_ALREADY_DELETED);
    }

    this.props.deletedAt = new Date();
    this.props.updatedAt = new Date();

    this.addDomainEvent(
      new ContainerDeletedEvent({
        containerId: this.id,
        ownerUserId: this.props.ownerUserId,
      }),
    );

    return Result.ok();
  }

  archive(): Result<void, ContainerDomainError> {
    if (this.props.deletedAt !== null) {
      return Result.fail(ContainerDomainError.CONTAINER_ALREADY_DELETED);
    }
    if (this.props.archivedAt !== null) {
      return Result.fail(ContainerDomainError.CONTAINER_ALREADY_ARCHIVED);
    }

    this.props.archivedAt = new Date();
    this.props.updatedAt = new Date();

    this.addDomainEvent(
      new CourseArchivedEvent({
        containerId: this.id,
        ownerUserId: this.props.ownerUserId,
      }),
    );

    return Result.ok();
  }

  restore(): Result<void, ContainerDomainError> {
    if (this.props.archivedAt === null) {
      return Result.fail(ContainerDomainError.CONTAINER_NOT_ARCHIVED);
    }

    this.props.archivedAt = null;
    this.props.updatedAt = new Date();

    this.addDomainEvent(
      new CourseRestoredEvent({
        containerId: this.id,
        ownerUserId: this.props.ownerUserId,
      }),
    );

    return Result.ok();
  }

  setSlug(slug: string): void {
    if (this.props.slug === null) {
      this.props.slug = slug;
      this.props.updatedAt = new Date();
    }
    // Slug is immutable after first assignment — silently ignore if already set.
  }

  setCurrentPublishedVersionId(versionId: string): void {
    this.props.currentPublishedVersionId = versionId;
    this.props.updatedAt = new Date();
  }
}

/**
 * One goal per entry, as the author would read them back: surrounding spaces and the
 * blank lines a textarea leaves behind are not goals.
 */
function normalizeLearningGoals(goals: string[]): string[] {
  return goals.map((goal) => goal.trim()).filter((goal) => goal !== '');
}

function sameGoals(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((goal, i) => goal === b[i]);
}
