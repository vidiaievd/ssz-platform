import { Injectable, Logger } from '@nestjs/common';
import type {
  CheckMode,
  CreateExerciseInput,
  ExerciseDefinition,
  ExercisePlacement,
  ExerciseTemplateDefinition,
  IContentClient,
  PracticedAtomRef,
} from '../../shared/application/ports/content-client.port.js';
import { ContentClientError } from '../../shared/application/ports/content-client.port.js';
import { Result } from '../../shared/kernel/result.js';
import { ExerciseDefinitionCache } from './exercise-definition-cache.js';
import { ExercisePlacementCache } from './exercise-placement-cache.js';
import { HttpContentClient } from '../http/http-content-client.js';

@Injectable()
export class CachedContentClient implements IContentClient {
  private readonly logger = new Logger(CachedContentClient.name);

  constructor(
    private readonly cache: ExerciseDefinitionCache,
    private readonly placementCache: ExercisePlacementCache,
    private readonly http: HttpContentClient,
  ) {}

  async getExerciseForAttempt(
    exerciseId: string,
    language: string,
    mode: CheckMode,
  ): Promise<Result<ExerciseDefinition, ContentClientError>> {
    const cached = await this.cache.get(exerciseId, language, mode);
    if (cached) {
      this.logger.debug(`Cache HIT: exercise ${exerciseId} lang=${language} mode=${mode}`);
      return Result.ok(cached);
    }

    this.logger.debug(`Cache MISS: exercise ${exerciseId} lang=${language} mode=${mode}`);
    const result = await this.http.getExerciseForAttempt(exerciseId, language, mode);

    if (result.isOk) {
      await this.cache.set(exerciseId, language, mode, result.value);
    }

    return result;
  }

  // Not cached: a right taken away has to be gone at the next start, not a TTL later.
  async canViewExercise(
    exerciseId: string,
    userId: string,
  ): Promise<Result<boolean, ContentClientError>> {
    return this.http.canViewExercise(exerciseId, userId);
  }

  // Not cached — fetched once per attempt start, and the relation graph changes
  // rarely enough that a stale cache isn't worth the complexity here.
  async getPracticedAtoms(
    exerciseId: string,
  ): Promise<Result<PracticedAtomRef[], ContentClientError>> {
    return this.http.getPracticedAtoms(exerciseId);
  }

  // Not cached, and not for the reason above: this is asked once per *probe* attempt, and
  // probes are the rare case by construction. A template that turned out to be worth
  // caching would want invalidating on a reseed, which is a moving part bought for a call
  // that hardly happens.
  async getTemplateByCode(
    code: string,
  ): Promise<Result<ExerciseTemplateDefinition, ContentClientError>> {
    return this.http.getTemplateByCode(code);
  }

  // Nothing to cache and nothing to invalidate: a promotion creates a row that did not
  // exist, so no entry here can be describing it yet.
  async createExercise(
    input: CreateExerciseInput,
  ): Promise<Result<{ exerciseId: string }, ContentClientError>> {
    return this.http.createExercise(input);
  }

  async getExercisePlacement(
    exerciseId: string,
  ): Promise<Result<ExercisePlacement, ContentClientError>> {
    const cached = await this.placementCache.get(exerciseId);
    if (cached) return Result.ok(cached);

    const result = await this.http.getExercisePlacement(exerciseId);
    if (result.isOk) {
      await this.placementCache.set(exerciseId, result.value);
    }

    return result;
  }
}
