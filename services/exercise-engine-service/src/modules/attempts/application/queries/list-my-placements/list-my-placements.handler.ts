import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ListMyPlacementsQuery } from './list-my-placements.query.js';
import {
  ATTEMPT_REPOSITORY,
  type IAttemptRepository,
} from '../../../domain/repositories/attempt.repository.js';
import type { Attempt } from '../../../domain/entities/attempt.entity.js';
import {
  CONTENT_CLIENT,
  type IContentClient,
} from '../../../../../shared/application/ports/content-client.port.js';

export interface MyPlacementEntry {
  exerciseId: string;
  /** The course the learner last worked on the exercise in. */
  courseId: string;
  /** The unit the runner is opened in; null when the exercise is in no unit any more. */
  unitId: string | null;
  /** The title as it read when the learner last started; null when it had none. */
  exerciseTitle: string | null;
  /** Names an untitled exercise by its type. */
  templateCode: string;
}

export interface ListMyPlacementsResult {
  items: MyPlacementEntry[];
}

/**
 * The review queue on the phone (platform plan 91, 1.8-75, OQ-137 (a)): an `EXERCISE` or
 * `EXERCISE_GAP` card names only the exercise, and VoxOrd's runner opens an exercise inside
 * its course and unit. The learner's latest attempt in a course says where they met it —
 * the same source and the same unit rule as «exercises with mistakes».
 *
 * Only the learner's own attempts, so an id they never worked on tells them nothing.
 * Never the answer, the key or a score.
 */
@QueryHandler(ListMyPlacementsQuery)
export class ListMyPlacementsHandler implements IQueryHandler<ListMyPlacementsQuery> {
  constructor(
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    @Inject(CONTENT_CLIENT) private readonly content: IContentClient,
  ) {}

  async execute(query: ListMyPlacementsQuery): Promise<ListMyPlacementsResult> {
    if (query.exerciseIds.length === 0) return { items: [] };
    const latest = await this.attempts.findLatestInCourse(query.userId, query.exerciseIds);
    return { items: await Promise.all(latest.map((attempt) => this.toEntry(attempt))) };
  }

  private async toEntry(attempt: Attempt): Promise<MyPlacementEntry> {
    return {
      exerciseId: attempt.exerciseId,
      // The repository selects only attempts made in a course.
      courseId: attempt.containerId as string,
      unitId: await this.unitOf(attempt),
      exerciseTitle: attempt.exercisePath?.exercise ?? null,
      templateCode: attempt.templateCode,
    };
  }

  /** Attempts started before the snapshot kept `moduleId` ask content (cached in Redis). */
  private async unitOf(attempt: Attempt): Promise<string | null> {
    const snapshot = attempt.exercisePath?.moduleId;
    if (snapshot) return snapshot;
    const placement = await this.content.getExercisePlacement(attempt.exerciseId);
    return placement.isOk ? placement.value.moduleId : null;
  }
}
