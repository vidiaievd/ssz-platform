import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { isAxiosError } from 'axios';
import type { AppConfig } from '../../config/configuration.js';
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

const PRACTICED_ATOM_TYPES: ReadonlySet<string> = new Set(['vocabulary_item', 'grammar_rule']);

@Injectable()
export class HttpContentClient implements IContentClient {
  private readonly logger = new Logger(HttpContentClient.name);
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeout: number;

  constructor(
    private readonly httpService: HttpService,
    config: ConfigService<AppConfig>,
  ) {
    const cfg = config.get<AppConfig['content']>('content')!;
    this.baseUrl = cfg.baseUrl;
    this.token = config.get<string>('internalServiceToken' as any)!;
    this.timeout = cfg.timeoutMs;
  }

  async getExerciseForAttempt(
    exerciseId: string,
    language: string,
    mode: CheckMode,
  ): Promise<Result<ExerciseDefinition, ContentClientError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get<ExerciseDefinition>(
          `${this.baseUrl}/api/v1/internal/exercises/${exerciseId}`,
          {
            params: { language, mode: mode.toLowerCase() },
            headers: { 'x-internal-token': this.token },
            timeout: this.timeout,
          },
        ),
      );
      return Result.ok(data);
    } catch (err) {
      return this.mapError(err, `getExerciseForAttempt(${exerciseId})`);
    }
  }

  async canViewExercise(
    exerciseId: string,
    userId: string,
  ): Promise<Result<boolean, ContentClientError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get<{ isVisible: boolean }>(
          `${this.baseUrl}/api/v1/internal/content-items/EXERCISE/${encodeURIComponent(exerciseId)}/visibility`,
          {
            params: { userId },
            headers: { 'x-internal-token': this.token },
            timeout: this.timeout,
          },
        ),
      );
      return Result.ok(data.isVisible === true);
    } catch (err) {
      return this.mapError(err, `canViewExercise(${exerciseId})`);
    }
  }

  async getPracticedAtoms(
    exerciseId: string,
  ): Promise<Result<PracticedAtomRef[], ContentClientError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get<Array<{ sourceType: string; sourceId: string }>>(
          `${this.baseUrl}/api/v1/internal/content-relations`,
          {
            params: {
              targetType: 'exercise',
              targetId: exerciseId,
              relationKind: 'practiced_by',
            },
            headers: { 'x-internal-token': this.token },
            timeout: this.timeout,
          },
        ),
      );
      return Result.ok(
        data
          // A text is a source of the same relation (plan 101, step 36), but not an atom.
          .filter((r) => PRACTICED_ATOM_TYPES.has(r.sourceType))
          .map((r) => ({ atomType: r.sourceType, atomId: r.sourceId })),
      );
    } catch (err) {
      return this.mapError(err, `getPracticedAtoms(${exerciseId})`);
    }
  }

  async getExercisePlacement(
    exerciseId: string,
  ): Promise<Result<ExercisePlacement, ContentClientError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get<ExercisePlacement>(
          `${this.baseUrl}/api/v1/internal/exercises/${exerciseId}/placement`,
          {
            headers: { 'x-internal-token': this.token },
            timeout: this.timeout,
          },
        ),
      );
      return Result.ok(data);
    } catch (err) {
      return this.mapError(err, `getExercisePlacement(${exerciseId})`);
    }
  }

  async getTemplateByCode(
    code: string,
  ): Promise<Result<ExerciseTemplateDefinition, ContentClientError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get<ExerciseTemplateDefinition>(
          `${this.baseUrl}/api/v1/internal/exercise-templates/${encodeURIComponent(code)}`,
          {
            headers: { 'x-internal-token': this.token },
            timeout: this.timeout,
          },
        ),
      );
      return Result.ok(data);
    } catch (err) {
      return this.mapError(err, `getTemplateByCode(${code})`);
    }
  }

  async createExercise(
    input: CreateExerciseInput,
  ): Promise<Result<{ exerciseId: string }, ContentClientError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.post<{ exerciseId: string }>(
          `${this.baseUrl}/api/v1/internal/exercises`,
          {
            ownerUserId: input.ownerUserId,
            templateCode: input.templateCode,
            targetLanguage: input.targetLanguage,
            difficultyLevel: input.difficultyLevel,
            content: input.content,
            expectedAnswers: input.expectedAnswers ?? {},
            ...(input.answerCheckSettings
              ? { answerCheckSettings: input.answerCheckSettings }
              : {}),
            targets: input.targets.map((target) => ({
              ...(target.itemKey === null ? {} : { itemKey: target.itemKey }),
              atomType: target.atomType,
              atomId: target.atomId,
              role: target.role,
            })),
          },
          {
            headers: { 'x-internal-token': this.token },
            timeout: this.timeout,
          },
        ),
      );
      return Result.ok(data);
    } catch (err) {
      return this.mapError(err, `createExercise(${input.templateCode})`);
    }
  }

  private mapError(err: unknown, context: string): Result<never, ContentClientError> {
    if (isAxiosError(err)) {
      const status = err.response?.status ?? 500;
      const message = (err.response?.data as any)?.message ?? err.message;
      this.logger.warn(`ContentClient [${context}] → ${status}: ${message}`);
      return Result.fail(new ContentClientError(status, message));
    }
    const message = err instanceof Error ? err.message : String(err);
    this.logger.error(`ContentClient [${context}] unexpected: ${message}`);
    return Result.fail(new ContentClientError(500, message));
  }
}
