import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { Inject, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import {
  ORGANIZATION_CLIENT,
  type IOrganizationClient,
} from '../../../../../shared/access-control/domain/ports/organization-client.port.js';
import { OrganizationServiceUnavailableException } from '../../../../../shared/access-control/infrastructure/clients/organization-service-unavailable.exception.js';
import { GetPreflightQuery } from './get-preflight.query.js';
import { TEMPLATE_CODE as GAP_FILL_TEMPLATE } from '@ssz/shared-kernel/wordbank-gapfill';
import { TEMPLATE_CODE as MATCH_PAIRS_TEMPLATE } from '@ssz/shared-kernel/match-pairs';
import { TEMPLATE_CODE as WRITING_TASK_TEMPLATE } from '@ssz/shared-kernel/writing-task';
import { TEMPLATE_CODE as SHORT_ANSWER_TEMPLATE } from '@ssz/shared-kernel/short-answer';
import { TEMPLATE_CODE as SENTENCE_SCHEMA_TEMPLATE } from '@ssz/shared-kernel/sentence-schema';
import { TEMPLATE_CODE as MULTIPLE_CHOICE_TEMPLATE } from '@ssz/shared-kernel/multiple-choice';
import { TEMPLATE_CODE as MULTIPLE_CHOICE_GROUP_TEMPLATE } from '@ssz/shared-kernel/multiple-choice-group';
import { TEMPLATE_CODE as SORT_INTO_BUCKETS_TEMPLATE } from '@ssz/shared-kernel/sort-into-buckets';
import { TEMPLATE_CODE as HIGHLIGHT_IN_TEXT_TEMPLATE } from '@ssz/shared-kernel/highlight-in-text';
import { TEMPLATE_CODE as DICTATION_TEMPLATE } from '@ssz/shared-kernel/dictation';
import {
  fromPersisted as readAloudFromPersisted,
  guideShown,
  TEMPLATE_CODE as READ_ALOUD_TEMPLATE,
  type GuidePrompt,
} from '@ssz/shared-kernel/read-aloud';
import {
  READ_ALOUD_GUIDE_SOURCE,
  type IReadAloudGuideSource,
} from '../../../../prosody/application/ports/read-aloud-guide.source.js';
import { TEMPLATE_CODE as INFORMATION_TRANSFER_TEMPLATE } from '@ssz/shared-kernel/information-transfer';
import { TEMPLATE_CODE as MINIMAL_PAIRS_TEMPLATE } from '@ssz/shared-kernel/minimal-pairs';
import { TEMPLATE_CODE as INFLECTION_TABLE_TEMPLATE } from '@ssz/shared-kernel/inflection-table';
import { TEMPLATE_CODE as ERROR_CORRECTION_TEMPLATE } from '@ssz/shared-kernel/error-correction';
import { TRANSLATE_TYPES } from '@ssz/shared-kernel/translate';
import { gapFillViolations } from './gap-fill-preflight.js';
import { matchPairsViolations } from './match-pairs-preflight.js';
import { writingTaskViolations } from './writing-task-preflight.js';
import { shortAnswerViolations } from './short-answer-preflight.js';
import { sentenceSchemaViolations } from './sentence-schema-preflight.js';
import { multipleChoiceViolations } from './multiple-choice-preflight.js';
import { multipleChoiceGroupViolations } from './multiple-choice-group-preflight.js';
import { sortIntoBucketsViolations } from './sort-into-buckets-preflight.js';
import { highlightInTextViolations } from './highlight-in-text-preflight.js';
import { dictationViolations } from './dictation-preflight.js';
import { inflectionTableViolations } from './inflection-table-preflight.js';
import { readAloudViolations } from './read-aloud-preflight.js';
import { informationTransferViolations } from './information-transfer-preflight.js';
import { minimalPairsViolations } from './minimal-pairs-preflight.js';
import { audioViolations } from './audio-preflight.js';
import { courseStructureViolations } from './course-structure-preflight.js';
import {
  isSelfStudyKeyTemplate,
  selfStudyKeyViolations,
  SUPERSEDED_BY_SELF_STUDY_NO_KEY,
} from './self-study-key-preflight.js';

export type RuleSeverity = 'blocker' | 'warning';

export interface RuleViolation {
  ruleCode: string;
  severity: RuleSeverity;
  itemType: string;
  itemId: string;
  detail: string;
}

export interface PreflightResult {
  versionId: string;
  containerId: string;
  blockers: RuleViolation[];
  warnings: RuleViolation[];
}

// Locales the platform ships with; missing container localizations are warnings.
const SUPPORTED_LOCALES = ['en', 'nb', 'uk', 'ru'];

// Templates with editorial rules of their own (`violationsFor`); only their documents are loaded.
const EDITORIAL_TEMPLATES: readonly string[] = [
  GAP_FILL_TEMPLATE,
  MATCH_PAIRS_TEMPLATE,
  WRITING_TASK_TEMPLATE,
  SHORT_ANSWER_TEMPLATE,
  SENTENCE_SCHEMA_TEMPLATE,
  MULTIPLE_CHOICE_TEMPLATE,
  MULTIPLE_CHOICE_GROUP_TEMPLATE,
  SORT_INTO_BUCKETS_TEMPLATE,
  HIGHLIGHT_IN_TEXT_TEMPLATE,
  DICTATION_TEMPLATE,
  INFLECTION_TABLE_TEMPLATE,
  READ_ALOUD_TEMPLATE,
  MINIMAL_PAIRS_TEMPLATE,
  INFORMATION_TRANSFER_TEMPLATE,
];

// Free-form templates read by the self-study rule alone (plan 91, step 1a.3d).
const SELF_STUDY_ONLY_TEMPLATES: readonly string[] = [ERROR_CORRECTION_TEMPLATE, ...TRANSLATE_TYPES];

// Markdown image without alt text: ![](url) — capturing group is the empty alt.
const IMG_NO_ALT_RE = /!\[\s*\]\(/g;

@QueryHandler(GetPreflightQuery)
export class GetPreflightHandler implements IQueryHandler<GetPreflightQuery, PreflightResult> {
  private readonly logger = new Logger(GetPreflightHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ORGANIZATION_CLIENT) private readonly organizationClient: IOrganizationClient,
    @Inject(READ_ALOUD_GUIDE_SOURCE) private readonly readAloudGuide: IReadAloudGuideSource,
  ) {}

  async execute(query: GetPreflightQuery): Promise<PreflightResult> {
    const version = await this.prisma.containerVersion.findUnique({
      where: { id: query.versionId },
      select: {
        id: true,
        containerId: true,
        container: {
          select: {
            containerType: true,
            levelSystem: true,
            ownerSchoolId: true,
            visibility: true,
          },
        },
      },
    });
    if (!version) throw new NotFoundException(`Version ${query.versionId} not found`);

    const [items, localizations, sections] = await Promise.all([
      this.prisma.containerItem.findMany({
        where: { containerVersionId: query.versionId },
        select: { id: true, itemType: true, itemId: true, sectionId: true },
      }),
      this.prisma.containerLocalization.findMany({
        where: { containerId: version.containerId },
        select: { languageCode: true },
      }),
      this.prisma.containerSection.findMany({
        where: { containerVersionId: query.versionId },
        select: { id: true, title: true },
      }),
    ]);

    const blockers: RuleViolation[] = [];
    const warnings: RuleViolation[] = [];

    const byType = groupBy(items, (i) => i.itemType);

    // SELF_STUDY_NO_KEY runs only where a learner without a school can arrive.
    const selfStudy =
      (byType['EXERCISE'] ?? []).length > 0 &&
      (await this.reachedWithoutSchool(
        version.containerId,
        version.container.containerType,
        version.container.visibility,
      ));

    const [, , , , moduleTypeCounts] = await Promise.all([
      this.checkLessons(byType['LESSON'] ?? [], blockers, warnings),
      this.checkVocabularyLists(byType['VOCABULARY_LIST'] ?? [], blockers, warnings),
      this.checkExercises(byType['EXERCISE'] ?? [], blockers, warnings, selfStudy),
      this.checkAudio(byType['EXERCISE'] ?? [], blockers, warnings),
      this.checkModules(byType['CONTAINER'] ?? [], blockers),
      this.checkGrammarRules(byType['GRAMMAR_RULE'] ?? [], blockers),
    ]);
    // A course keeps its material in modules, so the version-wide counts below take the
    // modules' items too — counting the course's own items alone warned on every course.
    const countOf = (itemType: string) =>
      (byType[itemType] ?? []).length + (moduleTypeCounts.get(itemType) ?? 0);

    await this.checkSpeechTasks(byType['EXERCISE'] ?? [], query.versionId, warnings);

    // ITEM_OUTSIDE_MODULE: material on a course itself, which learners never reach (OQ-6).
    blockers.push(...courseStructureViolations(version.container.containerType, items));

    // SECTION_EMPTY: a section in this version has no items assigned to it.
    const itemsBySection = groupBy(
      items.filter((i) => i.sectionId),
      (i) => i.sectionId as string,
    );
    for (const section of sections) {
      if ((itemsBySection[section.id] ?? []).length === 0) {
        blockers.push({
          ruleCode: 'SECTION_EMPTY',
          severity: 'blocker',
          itemType: 'SECTION',
          itemId: section.id,
          detail: `Section "${section.title}" has no items`,
        });
      }
    }

    // LEVEL_NO_TEACHER: on a school-owned COURSE with explicit level sections
    // (decision 3: top-level ContainerSection = CEFR/custom level), warn per level
    // when no group in the school is assigned to teach the course at all.
    if (
      version.container.containerType === 'COURSE' &&
      version.container.levelSystem !== 'SINGLE' &&
      version.container.ownerSchoolId &&
      sections.length > 0
    ) {
      try {
        const teachers = await this.organizationClient.getCourseTeachers(
          version.container.ownerSchoolId,
          version.containerId,
        );
        if (teachers.length === 0) {
          for (const section of sections) {
            warnings.push({
              ruleCode: 'LEVEL_NO_TEACHER',
              severity: 'warning',
              itemType: 'SECTION',
              itemId: section.id,
              detail: `Level "${section.title}" has no assigned teacher`,
            });
          }
        }
      } catch (err) {
        if (err instanceof OrganizationServiceUnavailableException) {
          this.logger.warn(
            `Skipping LEVEL_NO_TEACHER check — organization-service unavailable: ${err.message}`,
          );
        } else {
          throw err;
        }
      }
    }

    // NO_GRAMMAR: no grammar-rule items in this version or its modules.
    if (countOf('GRAMMAR_RULE') === 0) {
      warnings.push({
        ruleCode: 'NO_GRAMMAR',
        severity: 'warning',
        itemType: 'VERSION',
        itemId: query.versionId,
        detail: 'Version has no grammar rule items',
      });
    }

    // EXERCISE_COUNT_LOW: fewer than 4 exercise items, the modules' included.
    const exerciseCount = countOf('EXERCISE');
    if (exerciseCount < 4) {
      warnings.push({
        ruleCode: 'EXERCISE_COUNT_LOW',
        severity: 'warning',
        itemType: 'VERSION',
        itemId: query.versionId,
        detail: `Version has ${exerciseCount} exercise${exerciseCount === 1 ? '' : 's'} (minimum recommended: 4)`,
      });
    }

    // LOCALE_INCOMPLETE: container is missing localizations for some platform locales.
    const existingLocales = new Set(localizations.map((l) => l.languageCode));
    const missingLocales = SUPPORTED_LOCALES.filter((l) => !existingLocales.has(l));
    if (missingLocales.length > 0) {
      warnings.push({
        ruleCode: 'LOCALE_INCOMPLETE',
        severity: 'warning',
        itemType: 'CONTAINER',
        itemId: version.containerId,
        detail: `Missing localizations for: ${missingLocales.join(', ')}`,
      });
    }

    return { versionId: query.versionId, containerId: version.containerId, blockers, warnings };
  }

  /**
   * Whether a learner without a school can take this container's exercises: it is public, or it
   * is a module of a public course (a course's exercises live in its modules, and each module is
   * judged on its own publication — its own visibility need not be the course's).
   */
  private async reachedWithoutSchool(
    containerId: string,
    containerType: string,
    visibility: string,
  ): Promise<boolean> {
    if (visibility === 'PUBLIC') return true;
    if (containerType !== 'MODULE') return false;
    const holder = await this.prisma.containerItem.findFirst({
      where: {
        itemType: 'CONTAINER',
        itemId: containerId,
        containerVersion: {
          status: { in: ['DRAFT', 'PUBLISHED'] },
          container: { visibility: 'PUBLIC', deletedAt: null },
        },
      },
      select: { id: true },
    });
    return holder !== null;
  }

  private async checkLessons(
    items: Array<{ itemType: string; itemId: string }>,
    blockers: RuleViolation[],
    warnings: RuleViolation[],
  ): Promise<void> {
    if (items.length === 0) return;

    const lessonIds = items.map((i) => i.itemId);

    const [lessons, publishedVariants] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { id: { in: lessonIds } },
        select: { id: true, kind: true, liveStartsAt: true },
      }),
      // Load all PUBLISHED variants for these lessons in one query.
      this.prisma.lessonContentVariant.findMany({
        where: {
          lessonId: { in: lessonIds },
          status: 'PUBLISHED',
          deletedAt: null,
        },
        select: {
          id: true,
          lessonId: true,
          bodyMarkdown: true,
          transcript: true,
          mediaRefs: { select: { mediaType: true } },
        },
      }),
    ]);

    const kindByLesson = new Map(lessons.map((l) => [l.id, l.kind]));
    const liveStartsAtByLesson = new Map(lessons.map((l) => [l.id, l.liveStartsAt]));
    const variantsByLesson = groupBy(publishedVariants, (v) => v.lessonId);

    for (const item of items) {
      const variants = variantsByLesson[item.itemId] ?? [];

      // LIVE_NO_SCHEDULE: LIVE-kind lesson has no scheduled start time yet.
      if (kindByLesson.get(item.itemId) === 'LIVE' && !liveStartsAtByLesson.get(item.itemId)) {
        warnings.push({
          ruleCode: 'LIVE_NO_SCHEDULE',
          severity: 'warning',
          itemType: 'LESSON',
          itemId: item.itemId,
          detail: 'Live lesson has no scheduled start time',
        });
      }

      // READ_NO_TITLE: lesson has no published variant — students see nothing.
      if (variants.length === 0) {
        blockers.push({
          ruleCode: 'READ_NO_TITLE',
          severity: 'blocker',
          itemType: 'LESSON',
          itemId: item.itemId,
          detail: 'Lesson has no published variant',
        });
        continue;
      }

      // MEDIA_NO_ALT: any published variant body contains an image without alt text.
      for (const variant of variants) {
        if (IMG_NO_ALT_RE.test(variant.bodyMarkdown)) {
          IMG_NO_ALT_RE.lastIndex = 0; // reset stateful regex
          blockers.push({
            ruleCode: 'MEDIA_NO_ALT',
            severity: 'blocker',
            itemType: 'LESSON',
            itemId: item.itemId,
            detail: 'Lesson variant contains image(s) without alt text',
          });
          break;
        }
        IMG_NO_ALT_RE.lastIndex = 0;
      }

      // VIDEO_NO_SOURCE: VIDEO-kind lesson has no published variant with a video media ref.
      if (kindByLesson.get(item.itemId) === 'VIDEO') {
        const hasVideoSource = variants.some((v) =>
          v.mediaRefs.some((ref) => ref.mediaType === 'VIDEO'),
        );
        if (!hasVideoSource) {
          blockers.push({
            ruleCode: 'VIDEO_NO_SOURCE',
            severity: 'blocker',
            itemType: 'LESSON',
            itemId: item.itemId,
            detail: 'Video lesson has no video source in its published variant',
          });
        }
      }

      // AUDIO_NO_TRACK / AUDIO_NO_TRANSCRIPT: AUDIO-kind lesson missing its audio
      // source or transcript in the published variant.
      if (kindByLesson.get(item.itemId) === 'AUDIO') {
        const hasAudioSource = variants.some((v) =>
          v.mediaRefs.some((ref) => ref.mediaType === 'AUDIO'),
        );
        if (!hasAudioSource) {
          blockers.push({
            ruleCode: 'AUDIO_NO_TRACK',
            severity: 'blocker',
            itemType: 'LESSON',
            itemId: item.itemId,
            detail: 'Audio lesson has no audio track in its published variant',
          });
        }

        const hasTranscript = variants.some((v) => !!v.transcript?.trim());
        if (!hasTranscript) {
          blockers.push({
            ruleCode: 'AUDIO_NO_TRANSCRIPT',
            severity: 'blocker',
            itemType: 'LESSON',
            itemId: item.itemId,
            detail: 'Audio lesson has no transcript in its published variant',
          });
        }
      }
    }
  }

  /** MODULE_EMPTY per module; answers how many items of each type the modules hold. */
  private async checkModules(
    items: Array<{ itemType: string; itemId: string }>,
    blockers: RuleViolation[],
  ): Promise<Map<string, number>> {
    const typeCounts = new Map<string, number>();
    if (items.length === 0) return typeCounts;

    const moduleContainerIds = items.map((i) => i.itemId);

    const moduleContainers = await this.prisma.container.findMany({
      where: { id: { in: moduleContainerIds } },
      select: { id: true, currentPublishedVersionId: true },
    });
    const containerById = new Map(moduleContainers.map((c) => [c.id, c]));

    // Prefer the module's own draft version (what's actually being authored);
    // fall back to its currently published version if no draft exists.
    const draftVersions = await this.prisma.containerVersion.findMany({
      where: { containerId: { in: moduleContainerIds }, status: 'DRAFT' },
      select: { id: true, containerId: true },
    });
    const draftVersionByContainer = new Map(draftVersions.map((v) => [v.containerId, v.id]));

    const resolvedVersionIds = items
      .map(
        (item) =>
          draftVersionByContainer.get(item.itemId) ??
          containerById.get(item.itemId)?.currentPublishedVersionId,
      )
      .filter((id): id is string => !!id);

    const itemCounts = await this.prisma.containerItem.groupBy({
      by: ['containerVersionId', 'itemType'],
      where: { containerVersionId: { in: resolvedVersionIds } },
      _count: { id: true },
    });
    const countByVersion = new Map<string, number>();
    for (const c of itemCounts) {
      countByVersion.set(
        c.containerVersionId,
        (countByVersion.get(c.containerVersionId) ?? 0) + c._count.id,
      );
    }
    // A module placed twice is counted once: `groupBy` answers each version once.
    for (const c of itemCounts) {
      typeCounts.set(c.itemType, (typeCounts.get(c.itemType) ?? 0) + c._count.id);
    }

    for (const item of items) {
      const versionId =
        draftVersionByContainer.get(item.itemId) ??
        containerById.get(item.itemId)?.currentPublishedVersionId;

      // MODULE_EMPTY: module has no resolvable version, or its version has no items.
      if (!versionId || (countByVersion.get(versionId) ?? 0) === 0) {
        blockers.push({
          ruleCode: 'MODULE_EMPTY',
          severity: 'blocker',
          itemType: 'CONTAINER',
          itemId: item.itemId,
          detail: 'Module has no items',
        });
      }
    }
    return typeCounts;
  }

  private async checkGrammarRules(
    items: Array<{ itemType: string; itemId: string }>,
    blockers: RuleViolation[],
  ): Promise<void> {
    if (items.length === 0) return;

    const grammarRuleIds = items.map((i) => i.itemId);

    const publishedExplanations = await this.prisma.grammarRuleExplanation.findMany({
      where: {
        grammarRuleId: { in: grammarRuleIds },
        status: 'PUBLISHED',
        deletedAt: null,
      },
      select: { grammarRuleId: true },
    });
    const publishedRuleIds = new Set(publishedExplanations.map((e) => e.grammarRuleId));

    for (const item of items) {
      // DRAFT_ITEM: grammar rule has no published explanation — it is still a draft.
      if (!publishedRuleIds.has(item.itemId)) {
        blockers.push({
          ruleCode: 'DRAFT_ITEM',
          severity: 'blocker',
          itemType: 'GRAMMAR_RULE',
          itemId: item.itemId,
          detail: 'Grammar rule has no published explanation',
        });
      }
    }
  }

  private async checkVocabularyLists(
    items: Array<{ itemType: string; itemId: string }>,
    blockers: RuleViolation[],
    warnings: RuleViolation[],
  ): Promise<void> {
    if (items.length === 0) return;

    const listIds = items.map((i) => i.itemId);

    const vocabItems = await this.prisma.vocabularyItem.findMany({
      where: { vocabularyListId: { in: listIds }, deletedAt: null },
      select: {
        id: true,
        vocabularyListId: true,
        pronunciationAudioMediaId: true,
        translations: { select: { id: true } },
      },
    });

    for (const item of vocabItems) {
      // VOCAB_NO_TRANSLATION: item has no translation in any language.
      if (item.translations.length === 0) {
        blockers.push({
          ruleCode: 'VOCAB_NO_TRANSLATION',
          severity: 'blocker',
          itemType: 'VOCABULARY_ITEM',
          itemId: item.id,
          detail: 'Vocabulary item has no translations',
        });
      }

      // VOCAB_NO_AUDIO: item has no pronunciation audio.
      if (!item.pronunciationAudioMediaId) {
        warnings.push({
          ruleCode: 'VOCAB_NO_AUDIO',
          severity: 'warning',
          itemType: 'VOCABULARY_ITEM',
          itemId: item.id,
          detail: 'Vocabulary item has no pronunciation audio',
        });
      }
    }
  }

  /**
   * The audio layer, on every template rather than seven — plan 56 §3.8.
   *
   * A query of its own, and not a widening of `checkExercises`: an exercise that says
   * "listen" can be any of the thirteen, and loading every document of the version to
   * find the few that do would read a whole course to check a handful of exercises.
   * Postgres can answer «which of these has audio switched on» from the JSON itself, so
   * it does — over both columns, because the draft is what publication promotes.
   */
  private async checkAudio(
    items: Array<{ itemType: string; itemId: string }>,
    blockers: RuleViolation[],
    warnings: RuleViolation[],
  ): Promise<void> {
    if (items.length === 0) return;

    const withAudio = await this.prisma.exercise.findMany({
      where: {
        id: { in: items.map((i) => i.itemId) },
        OR: [
          { content: { path: ['audio', 'enabled'], equals: true } },
          { draftContent: { path: ['audio', 'enabled'], equals: true } },
        ],
      },
      select: {
        id: true,
        content: true,
        draftContent: true,
        draftUpdatedAt: true,
        template: { select: { code: true } },
      },
    });

    for (const exercise of withAudio) {
      const pending = exercise.draftUpdatedAt !== null;
      const violations = audioViolations({
        id: exercise.id,
        templateCode: exercise.template.code,
        content: pending ? exercise.draftContent : exercise.content,
      });

      for (const violation of violations) {
        (violation.severity === 'blocker' ? blockers : warnings).push(violation);
      }
    }
  }

  /**
   * The prosody layers and open lexicon words of a `read_aloud` with the pronunciation guide
   * on (plan 86, step 6h.2c), against the prompt texts of the document being judged — the
   * draft when there is one. Undefined for a guide that is off: nothing beside the document
   * is then asked of the author, and nothing is read.
   */
  private async readAloudGuideOf(document: {
    id: string;
    content: unknown;
    expectedAnswers: unknown;
    language?: string | null;
  }): Promise<Record<string, GuidePrompt> | undefined> {
    const parsed = readAloudFromPersisted(document.content, document.expectedAnswers);
    if (!guideShown(parsed) || !document.language) return undefined;
    return this.readAloudGuide.guideOf(document.id, document.language, parsed.prompts);
  }

  /**
   * SPEECH_TASK_NO_CRITERIA (plan 103, OQ-213): one warning for the version, never a blocker.
   * Without `yes` / `partly` the AI puts no mark; a teacher does not need them.
   */
  private async checkSpeechTasks(
    items: Array<{ itemId: string }>,
    versionId: string,
    warnings: RuleViolation[],
  ): Promise<void> {
    if (items.length === 0) return;
    const rows = await this.prisma.exerciseItemTarget.findMany({
      where: { exerciseId: { in: items.map((i) => i.itemId) }, atomType: 'SPEECH_TASK' },
      select: { exerciseId: true, atomId: true, criteria: true },
    });
    const bare = rows.filter((row) => row.criteria === null);
    if (bare.length === 0) return;
    const tasks = [...new Set(bare.map((row) => row.atomId))].sort();
    warnings.push({
      ruleCode: 'SPEECH_TASK_NO_CRITERIA',
      severity: 'warning',
      itemType: 'VERSION',
      itemId: versionId,
      detail: `The AI cannot mark these speech tasks, their "done" and "partly done" are not described: ${tasks.join(', ')}`,
    });
  }

  private async checkExercises(
    items: Array<{ itemType: string; itemId: string }>,
    blockers: RuleViolation[],
    warnings: RuleViolation[],
    selfStudy = false,
  ): Promise<void> {
    if (items.length === 0) return;

    const exerciseIds = items.map((i) => i.itemId);

    const [instructions, exercises] = await Promise.all([
      this.prisma.exerciseInstruction.findMany({
        where: { exerciseId: { in: exerciseIds } },
        select: { exerciseId: true },
      }),
      // Only the templates that carry their own editorial rules need their
      // documents loaded (plus, where self-study learners arrive, the free-form
      // ones the self-study rule reads); the rest are covered by EXERCISE_INCOMPLETE alone.
      this.prisma.exercise.findMany({
        where: {
          id: { in: exerciseIds },
          template: {
            code: {
              in: selfStudy
                ? [...EDITORIAL_TEMPLATES, ...SELF_STUDY_ONLY_TEMPLATES]
                : [...EDITORIAL_TEMPLATES],
            },
          },
        },
        // The draft too: pre-flight answers "is this publishable", and publishing
        // is what promotes the draft. Judging the live document would clear a
        // publish on work the author has already replaced.
        select: {
          id: true,
          content: true,
          expectedAnswers: true,
          draftContent: true,
          draftExpectedAnswers: true,
          draftUpdatedAt: true,
          // Read by `multiple_choice` alone, and by two of its rules: the distractor
          // audit's list of absolutes and its duplicate comparison are language-bound,
          // and a pack chosen by anything other than the course language would look for
          // Norwegian words in Ukrainian text (plan 53 §3.6).
          targetLanguage: true,
          template: { select: { code: true } },
        },
      }),
    ]);

    const instructionsByExercise = new Set(instructions.map((i) => i.exerciseId));

    for (const item of items) {
      if (!instructionsByExercise.has(item.itemId)) {
        blockers.push({
          ruleCode: 'EXERCISE_INCOMPLETE',
          severity: 'blocker',
          itemType: 'EXERCISE',
          itemId: item.itemId,
          detail: 'Exercise has no instruction text',
        });
      }
    }

    for (const exercise of exercises) {
      const pending = exercise.draftUpdatedAt !== null;
      const document = {
        id: exercise.id,
        content: pending ? exercise.draftContent : exercise.content,
        expectedAnswers: pending ? exercise.draftExpectedAnswers : exercise.expectedAnswers,
        language: exercise.targetLanguage,
      };
      const code = exercise.template.code;
      const selfStudyViolations =
        selfStudy && isSelfStudyKeyTemplate(code) ? selfStudyKeyViolations(code, document) : [];
      let violations: RuleViolation[] = [];
      if (EDITORIAL_TEMPLATES.includes(code)) {
        const guide = code === READ_ALOUD_TEMPLATE ? await this.readAloudGuideOf(document) : undefined;
        violations = violationsFor(code, document, guide);
      }
      if (selfStudyViolations.length > 0) {
        violations = [
          ...violations.filter((v) => !SUPERSEDED_BY_SELF_STUDY_NO_KEY.includes(v.ruleCode)),
          ...selfStudyViolations,
        ];
      }

      for (const violation of violations) {
        (violation.severity === 'blocker' ? blockers : warnings).push(violation);
      }
    }
  }
}

/**
 * `writing_task` matters more here than the two auto-checked templates. Gap-fill and
 * match-pairs are auto-checked, so an editorial hole shows up the first time a student
 * answers; a writing task published with an empty rubric surfaces only when a teacher
 * opens a submitted text and finds nothing to mark it against.
 *
 * `short_answer` is auto-checked and still belongs with the writing task, because the
 * way it fails is silent: a key whose phrases match nothing does not error, it simply
 * marks every correct answer as covering none of the points. Its rules also skip the
 * documents of the old form, which have none of the fields these rules ask about.
 *
 * `sentence_schema` fails more silently still. A sentence whose words are not all placed
 * has no key, so the student projection drops it: the exercise publishes clean and shows
 * fewer sentences than the author wrote, or an empty board. Nothing errors, and nobody
 * is told.
 *
 * `multiple_choice` fails the same way and more often, because the key is not in the
 * content at all: a question with no correct option marked still projects, still renders,
 * and marks every pick wrong. Its rules skip documents of the old form, which have none
 * of the fields they ask about.
 *
 * `multiple_choice_group` fails one step earlier still. A statement with no column marked
 * is not shown to the student and marked wrong — it is *dropped*, because the readiness of
 * a row is decided by the key column that the projection is otherwise withholding. The
 * table publishes clean and shows fewer statements than the author wrote, or none at all.
 * Its rules skip documents of the old form for the same reason as `multiple_choice`'s.
 *
 * `sort_into_buckets` (plan 66) fails the same way: an item with no bucket is dropped by
 * the projection, not marked wrong. It has one form only, so nothing is skipped.
 *
 * `highlight_in_text` (plan 67) too: a question with nothing marked is dropped. It also
 * carries the one check the server makes that the builder never needs to — that every
 * span still sits on token edges of the text (decision Q3-A, `HT_SPAN_OFF_TOKENS`).
 *
 * `dictation` (plan 68) fails loudly rather than silently — an unfinished sentence is a
 * blocker, not a drop — but it earns its place here for the same structural reason as the
 * rest: its rules read the key column, which only this query loads.
 *
 * `inflection_table` (plan 69) drops an asked cell without a key, as `sort_into_buckets` drops
 * an item without a bucket: the key is in the other column.
 *
 * `read_aloud` (plan 70) fails loudly: a prompt with no listening note is a blocker. Its notes
 * and focus words are in the key column, which only this query loads.
 *
 * `minimal_pairs` (plan 72) is the kernel's `issues` too: the note per pair is in the key column,
 * and the duration of a clip is in the document, so no media lookup is needed here.
 *
 * `information_transfer` (plan 73) is the kernel's `issues` too: the key and its explanation are in
 * the key column. The clip's own rules are the audio layer's (`audio-preflight.ts`).
 */
function violationsFor(
  templateCode: string,
  document: { id: string; content: unknown; expectedAnswers: unknown; language?: string },
  readAloudGuide?: Readonly<Record<string, GuidePrompt>>,
): RuleViolation[] {
  if (templateCode === MATCH_PAIRS_TEMPLATE) return matchPairsViolations(document);
  if (templateCode === WRITING_TASK_TEMPLATE) return writingTaskViolations(document);
  if (templateCode === SHORT_ANSWER_TEMPLATE) return shortAnswerViolations(document);
  if (templateCode === SENTENCE_SCHEMA_TEMPLATE) return sentenceSchemaViolations(document);
  if (templateCode === MULTIPLE_CHOICE_TEMPLATE) return multipleChoiceViolations(document);
  if (templateCode === MULTIPLE_CHOICE_GROUP_TEMPLATE) {
    return multipleChoiceGroupViolations(document);
  }
  if (templateCode === SORT_INTO_BUCKETS_TEMPLATE) return sortIntoBucketsViolations(document);
  if (templateCode === HIGHLIGHT_IN_TEXT_TEMPLATE) return highlightInTextViolations(document);
  if (templateCode === DICTATION_TEMPLATE) return dictationViolations(document);
  if (templateCode === INFLECTION_TABLE_TEMPLATE) return inflectionTableViolations(document);
  if (templateCode === READ_ALOUD_TEMPLATE) return readAloudViolations(document, readAloudGuide);
  if (templateCode === MINIMAL_PAIRS_TEMPLATE) return minimalPairsViolations(document);
  if (templateCode === INFORMATION_TRANSFER_TEMPLATE) return informationTransferViolations(document);
  return gapFillViolations(document);
}

function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const item of arr) {
    const k = key(item);
    (out[k] ??= []).push(item);
  }
  return out;
}
