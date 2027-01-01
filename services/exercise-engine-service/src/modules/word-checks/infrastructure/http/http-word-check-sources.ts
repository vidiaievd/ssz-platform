import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import type { AppConfig } from '../../../../config/configuration.js';
import { Result } from '../../../../shared/kernel/result.js';
import {
  WordCheckSourceError,
  type IReadableWords,
  type IWordCheckDoor,
  type ReadableWord,
  type WordCheckStanding,
} from '../../application/ports/word-check.ports.js';

/** A failed call as the ports report it: the answered status, or 503 when the service was away. */
function sourceError(source: WordCheckSourceError['source'], err: unknown): WordCheckSourceError {
  const status = isAxiosError(err) ? (err.response?.status ?? 503) : 500;
  return new WordCheckSourceError(source, status, err instanceof Error ? err.message : String(err));
}

/** content-service `GET /api/v1/internal/vocabulary-items/:id/readable`, behind `x-internal-token`. */
@Injectable()
export class HttpReadableWords implements IReadableWords {
  private readonly logger = new Logger(HttpReadableWords.name);
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeout: number;

  constructor(
    private readonly http: HttpService,
    config: ConfigService<AppConfig>,
  ) {
    const cfg = config.get<AppConfig['content']>('content')!;
    this.baseUrl = cfg.baseUrl;
    this.timeout = cfg.timeoutMs;
    this.token = config.get<string>('internalServiceToken' as any)!;
  }

  async read(itemId: string, userId: string): Promise<Result<ReadableWord | null, WordCheckSourceError>> {
    try {
      const { data } = await firstValueFrom(
        this.http.get<Partial<ReadableWord> | null>(
          `${this.baseUrl}/api/v1/internal/vocabulary-items/${encodeURIComponent(itemId)}/readable`,
          { params: { userId }, headers: { 'x-internal-token': this.token }, timeout: this.timeout },
        ),
      );
      if (typeof data?.word !== 'string' || typeof data.language !== 'string') {
        return Result.fail(new WordCheckSourceError('content', 502, 'content-service answered without a word'));
      }
      return Result.ok({ word: data.word, language: data.language });
    } catch (err) {
      const error = sourceError('content', err);
      if (error.statusCode === 404) return Result.ok(null);
      this.logger.warn(`Word ${itemId} → ${error.statusCode}: ${error.message}`);
      return Result.fail(error);
    }
  }
}

const STANDINGS: ReadonlySet<unknown> = new Set(['available', 'refused', 'failed']);

/** ai-service `POST /api/v1/internal/word-checks/access`, behind `x-internal-token`. */
@Injectable()
export class HttpWordCheckDoor implements IWordCheckDoor {
  private readonly logger = new Logger(HttpWordCheckDoor.name);
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeout: number;

  constructor(
    private readonly http: HttpService,
    config: ConfigService<AppConfig>,
  ) {
    const cfg = config.get<AppConfig['ai']>('ai')!;
    this.baseUrl = cfg.baseUrl;
    this.timeout = cfg.timeoutMs;
    this.token = config.get<string>('internalServiceToken' as any)!;
  }

  async standing(request: {
    userId: string;
    schoolId: string | null;
    perLearnerMonthlyCredits: number | null;
  }): Promise<Result<WordCheckStanding, WordCheckSourceError>> {
    try {
      const { data } = await firstValueFrom(
        this.http.post<WordCheckStanding>(`${this.baseUrl}/api/v1/internal/word-checks/access`, request, {
          headers: { 'x-internal-token': this.token },
          timeout: this.timeout,
        }),
      );
      if (!STANDINGS.has((data as { status?: unknown } | null)?.status)) {
        return Result.fail(new WordCheckSourceError('ai', 502, 'ai-service answered without an outcome'));
      }
      return Result.ok(data);
    } catch (err) {
      const error = sourceError('ai', err);
      this.logger.warn(`Word checks of ${request.userId} → ${error.statusCode}: ${error.message}`);
      return Result.fail(error);
    }
  }
}
