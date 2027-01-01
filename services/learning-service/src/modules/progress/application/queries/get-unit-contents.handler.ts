import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { BadRequestException, Inject, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { GetUnitContentsQuery } from './get-unit-contents.query.js';
import { PROGRESS_REPOSITORY, type IProgressRepository } from '../../domain/repositories/progress.repository.interface.js';
import {
  CONTENT_CLIENT,
  ContentClientError,
  type IContentClient,
  type ModuleReaderStructureItemRef,
} from '../../../../shared/application/ports/content-client.port.js';
import type { UserProgress } from '../../domain/entities/user-progress.entity.js';
import {
  ENROLLMENT_REPOSITORY,
  type IEnrollmentRepository,
} from '../../../enrollments/domain/repositories/enrollment.repository.interface.js';
import {
  ASSIGNMENT_REPOSITORY,
  type IAssignmentRepository,
} from '../../../assignments/domain/repositories/assignment.repository.interface.js';
import { ContentRef } from '../../../../shared/domain/value-objects/content-ref.js';

export type UnitItemStatus = 'locked' | 'available' | 'in_progress' | 'submitted' | 'completed';

export interface UnitContentsItem {
  id: string;
  contentType: string;
  contentId: string;
  /** The author's title; `null` for an untitled exercise — name it by `templateCode` (1.8-72). */
  title: string | null;
  /** The exercise's template; `null` for every other item type. */
  templateCode: string | null;
  lessonKind: string | null;
  durationMinutes: number | null;
  xpReward: number | null;
  status: UnitItemStatus;
  /**
   * The last attempt's score of work handed in and not passed yet; `null` otherwise. `in_progress` alone
   * cannot tell «begun» from «done with mistakes» (plan 903): with a score here it is the second.
   */
  lastScore: number | null;
}

export interface UnitContentsSection {
  id: string;
  title: string;
  items: UnitContentsItem[];
}

export interface UnitContentsResult {
  moduleId: string;
  moduleTitle: string | null;
  sections: UnitContentsSection[];
  ungroupedItems: UnitContentsItem[];
}

@QueryHandler(GetUnitContentsQuery)
export class GetUnitContentsHandler
  implements IQueryHandler<GetUnitContentsQuery, UnitContentsResult>
{
  constructor(
    @Inject(PROGRESS_REPOSITORY) private readonly progressRepo: IProgressRepository,
    @Inject(CONTENT_CLIENT) private readonly contentClient: IContentClient,
    @Inject(ENROLLMENT_REPOSITORY) private readonly enrollmentRepo: IEnrollmentRepository,
    @Inject(ASSIGNMENT_REPOSITORY) private readonly assignmentRepo: IAssignmentRepository,
  ) {}

  async execute(query: GetUnitContentsQuery): Promise<UnitContentsResult> {
    // Plan 91, 1.8-22: the table of contents names lessons and exercises, so it is shown only
    // to someone who may read the module — never to anyone who knows its id.
    if (!(await this.mayRead(query.userId, query.moduleId))) {
      throw new NotFoundException(`Module ${query.moduleId} not found`);
    }

    const structureResult = await this.contentClient.getModuleReaderStructure(query.moduleId);
    if (structureResult.isFail) {
      throw new BadRequestException(
        `Cannot fetch unit structure: ${(structureResult.error as ContentClientError).message}`,
      );
    }
    const structure = structureResult.value;

    // All items within a sub-lesson (module) are available at once — gating
    // now happens only between sub-lessons, not between items inside one
    // (course-access-and-navigation decision 2026-07-19, supersedes the old
    // plan 29 BE3.1 per-item sequential unlock).
    const flattened = structure.sections.flatMap((s) => s.items).concat(structure.ungroupedItems);

    const progressRows = await this.progressRepo.findByUserAndContentIds(
      query.userId,
      flattened.map((i) => i.ref.id),
    );
    const progressByContentId = new Map(progressRows.map((p) => [p.contentRef.id, p]));

    const toDto = (item: ModuleReaderStructureItemRef): UnitContentsItem => ({
      id: item.id,
      contentType: item.ref.type,
      contentId: item.ref.id,
      title: item.title,
      templateCode: item.templateCode,
      lessonKind: item.lessonKind,
      durationMinutes: item.durationMinutes,
      xpReward: item.xpReward,
      status: this.resolveStatus(progressByContentId.get(item.ref.id)),
      lastScore: this.lastScore(progressByContentId.get(item.ref.id)),
    });

    return {
      moduleId: structure.moduleId,
      moduleTitle: structure.moduleTitle,
      sections: structure.sections.map((s) => ({ id: s.id, title: s.title, items: s.items.map(toDto) })),
      ungroupedItems: structure.ungroupedItems.map(toDto),
    };
  }

  /**
   * Who may read a module's table of contents: whoever content-service lets view the module
   * (public material, the school's own learners and staff, a share), or a learner who studies
   * it here — enrolled in the module or in a course that holds it, or given it as an
   * assignment. The second half covers `private` / `assigned_only` courses, which content
   * shows to their owner only. Unknown to content → 404; content unreachable → 503.
   */
  private async mayRead(userId: string, moduleId: string): Promise<boolean> {
    const enrollments = await this.enrollmentRepo.findByUser(userId);
    if (enrollments.some((e) => e.containerId === moduleId)) return true;

    const ref = ContentRef.create('CONTAINER', moduleId);
    if (ref.isFail) return false;
    const visibility = await this.contentClient.checkVisibilityForUser(ref.value, userId);
    if (visibility.isFail) {
      if (visibility.error.statusCode === 404) return false;
      throw new ServiceUnavailableException('Content service is unavailable');
    }
    if (visibility.value.isVisible) return true;

    const assignments = await this.assignmentRepo.findByAssignee(userId);
    if (assignments.some((a) => a.deletedAt === null && a.contentRef.id === moduleId)) return true;

    const courseIds = new Set(enrollments.map((e) => e.containerId));
    for (const courseId of courseIds) {
      const leaves = await this.contentClient.getCourseLeafItems(courseId);
      if (leaves.isOk && leaves.value.some((leaf) => leaf.moduleId === moduleId)) return true;
    }
    return false;
  }

  private lastScore(progress: UserProgress | undefined): number | null {
    return progress?.status === 'IN_PROGRESS' && progress.attemptsCount > 0 ? progress.score : null;
  }

  private resolveStatus(progress: UserProgress | undefined): UnitItemStatus {
    if (progress?.status === 'COMPLETED') return 'completed';
    if (progress?.status === 'SUBMITTED') return 'submitted';
    if (progress?.status === 'IN_PROGRESS' || progress?.status === 'NEEDS_REVIEW') return 'in_progress';
    return 'available';
  }
}
