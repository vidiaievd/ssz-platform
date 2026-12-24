import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import {
  catalogLocales,
  normaliseCatalogLocale,
} from '../../../../../shared/grammar-atoms/catalog-text.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { ContainerDomainError } from '../../../domain/exceptions/container-domain.exceptions.js';
import type { AtomCoverageVersionScope } from '../get-atom-coverage/get-atom-coverage.query.js';
import { GetSpeechTaskSummaryQuery } from './get-speech-task-summary.query.js';

export interface SpeechTaskSummaryEntry {
  taskKey: string;
  /** Null when the task is gone (a school's own task from another school). */
  title: string | null;
  level: string | null;
  /** Exercises that train it. */
  exercises: number;
  /** Places it is named at: a turn of a dialogue, or a whole exercise. */
  places: number;
  /** Of those, how many say nothing about what done looks like: the AI cannot mark them. */
  withoutCriteria: number;
}

export interface SpeechTaskSummary {
  containerId: string;
  version: AtomCoverageVersionScope;
  tasks: SpeechTaskSummaryEntry[];
}

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** Which speech tasks a course, module or collection trains, and how often (plan 103, step 7). */
@QueryHandler(GetSpeechTaskSummaryQuery)
export class GetSpeechTaskSummaryHandler implements IQueryHandler<
  GetSpeechTaskSummaryQuery,
  Result<SpeechTaskSummary, ContainerDomainError>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: GetSpeechTaskSummaryQuery,
  ): Promise<Result<SpeechTaskSummary, ContainerDomainError>> {
    const container = await this.prisma.container.findFirst({
      where: { id: query.containerId, deletedAt: null },
      select: { id: true, ownerSchoolId: true },
    });
    if (!container) return Result.fail(ContainerDomainError.CONTAINER_NOT_FOUND);

    const exerciseIds = new Set<string>();
    await this.collect(query.containerId, query.version, exerciseIds, new Set());

    const rows =
      exerciseIds.size === 0
        ? []
        : await this.prisma.exerciseItemTarget.findMany({
            where: {
              exerciseId: { in: [...exerciseIds] },
              atomType: 'SPEECH_TASK',
              exercise: { deletedAt: null },
            },
            select: { exerciseId: true, atomId: true, criteria: true },
          });

    const byTask = new Map<string, { exercises: Set<string>; places: number; bare: number }>();
    for (const row of rows) {
      const seen = byTask.get(row.atomId) ?? { exercises: new Set(), places: 0, bare: 0 };
      seen.exercises.add(row.exerciseId);
      seen.places += 1;
      if (row.criteria === null) seen.bare += 1;
      byTask.set(row.atomId, seen);
    }

    const locale = normaliseCatalogLocale(query.locale);
    const descriptors =
      byTask.size === 0
        ? []
        : await this.prisma.canDoDescriptor.findMany({
            where: {
              key: { in: [...byTask.keys()] },
              deletedAt: null,
              OR: [
                { ownerSchoolId: null },
                ...(container.ownerSchoolId ? [{ ownerSchoolId: container.ownerSchoolId }] : []),
              ],
            },
            select: {
              key: true,
              cefrLevel: true,
              position: true,
              localizations: { select: { language: true, text: true } },
            },
          });
    const known = new Map(descriptors.map((d) => [d.key as string, d]));

    const tasks = [...byTask].map(([taskKey, seen]) => {
      const task = known.get(taskKey);
      const title = catalogLocales(locale)
        .map((l) => task?.localizations.find((t) => t.language === l)?.text)
        .find((text) => text !== undefined);
      return {
        taskKey,
        title: title ?? task?.localizations[0]?.text ?? null,
        level: task?.cefrLevel ?? null,
        exercises: seen.exercises.size,
        places: seen.places,
        withoutCriteria: seen.bare,
      };
    });
    tasks.sort(
      (a, b) =>
        LEVELS.indexOf(a.level ?? '') - LEVELS.indexOf(b.level ?? '') ||
        (known.get(a.taskKey)?.position ?? Number.MAX_SAFE_INTEGER) -
          (known.get(b.taskKey)?.position ?? Number.MAX_SAFE_INTEGER) ||
        a.taskKey.localeCompare(b.taskKey),
    );

    return Result.ok({ containerId: container.id, version: query.version, tasks });
  }

  private async collect(
    containerId: string,
    version: AtomCoverageVersionScope,
    exerciseIds: Set<string>,
    visited: Set<string>,
  ): Promise<void> {
    if (visited.has(containerId)) return;
    visited.add(containerId);

    const container = await this.prisma.container.findFirst({
      where: { id: containerId, deletedAt: null },
      select: { currentPublishedVersionId: true },
    });
    if (!container) return;
    let versionId = container.currentPublishedVersionId;
    if (version === 'draft') {
      const draft = await this.prisma.containerVersion.findFirst({
        where: { containerId, status: 'DRAFT' },
        orderBy: [{ versionNumber: 'desc' }],
        select: { id: true },
      });
      versionId = draft?.id ?? versionId;
    }
    if (versionId === null) return;

    const items = await this.prisma.containerItem.findMany({
      where: { containerVersionId: versionId },
      select: { itemType: true, itemId: true },
    });
    for (const item of items) {
      if (item.itemType === 'CONTAINER') {
        await this.collect(item.itemId, version, exerciseIds, visited);
      } else if (item.itemType === 'EXERCISE') {
        exerciseIds.add(item.itemId);
      }
    }
  }
}
