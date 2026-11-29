import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { isAxiosError } from 'axios';
import type { AppConfig } from '../../config/configuration.js';
import {
  TrainerNeighbourError,
  type IPassageWords,
  type IWordReferences,
  type PassageWord,
  type ReferenceSound,
  type WordReferenceAnswer,
} from '../../shared/application/ports/pronunciation-trainer.port.js';
import { Result } from '../../shared/kernel/result.js';

/**
 * A word heard for the first time is synthesized, heard back and its F0 tracked behind this call
 * (plan 95, step 2): seconds, not media's usual milliseconds. Later asks are a table read.
 */
const WORD_REFERENCE_TIMEOUT_MS = 60_000;

function failure(logger: Logger, context: string, err: unknown): Result<never, TrainerNeighbourError> {
  const status = isAxiosError(err) ? (err.response?.status ?? 503) : 500;
  const message = err instanceof Error ? err.message : String(err);
  logger.warn(`${context} → ${status}: ${message}`);
  return Result.fail(new TrainerNeighbourError(status, message));
}

/** ai-service `POST /api/v1/internal/pronunciation/passage-words`, behind `x-internal-token`. */
@Injectable()
export class HttpPassageWordsClient implements IPassageWords {
  private readonly logger = new Logger(HttpPassageWordsClient.name);
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeout: number;

  constructor(
    private readonly httpService: HttpService,
    config: ConfigService<AppConfig>,
  ) {
    const cfg = config.get<AppConfig['ai']>('ai')!;
    this.baseUrl = cfg.baseUrl;
    this.token = config.get<string>('internalServiceToken' as any)!;
    this.timeout = cfg.timeoutMs;
  }

  async of(language: string, text: string): Promise<Result<PassageWord[], TrainerNeighbourError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.post<{ words?: unknown }>(
          `${this.baseUrl}/api/v1/internal/pronunciation/passage-words`,
          { language, text },
          { headers: { 'x-internal-token': this.token }, timeout: this.timeout },
        ),
      );
      const words = Array.isArray(data?.words) ? (data.words as unknown[]) : null;
      const read = words?.every(
        (w) => typeof (w as PassageWord)?.text === 'string' && typeof (w as PassageWord)?.functionWord === 'boolean',
      );
      if (!words || !read) return Result.fail(new TrainerNeighbourError(502, 'ai-service answered no passage words'));
      return Result.ok(words as PassageWord[]);
    } catch (err) {
      return failure(this.logger, 'PassageWords', err);
    }
  }
}

/** media-service `POST /api/v1/internal/media/pronunciation/word-reference`, behind `x-internal-token`. */
@Injectable()
export class HttpWordReferencesClient implements IWordReferences {
  private readonly logger = new Logger(HttpWordReferencesClient.name);
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(
    private readonly httpService: HttpService,
    config: ConfigService<AppConfig>,
  ) {
    this.baseUrl = config.get<AppConfig['media']>('media')!.baseUrl;
    this.token = config.get<string>('internalServiceToken' as any)!;
  }

  async reference(language: string, word: string): Promise<Result<WordReferenceAnswer, TrainerNeighbourError>> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.post<Record<string, unknown>>(
          `${this.baseUrl}/api/v1/internal/media/pronunciation/word-reference`,
          { language, word },
          { headers: { 'x-internal-token': this.token }, timeout: WORD_REFERENCE_TIMEOUT_MS },
        ),
      );
      const answer = readWordReference(data);
      return answer ? Result.ok(answer) : Result.fail(new TrainerNeighbourError(502, 'media-service answered no reference'));
    } catch (err) {
      return failure(this.logger, `WordReference «${word}»`, err);
    }
  }
}

/** media's answer, checked; null when it is not one. Exported for tests. */
export function readWordReference(data: Record<string, unknown> | null | undefined): WordReferenceAnswer | null {
  if (!data) return null;
  const tone = data.tone === 1 || data.tone === 2 ? data.tone : null;
  if (data.status === 'rejected' || data.status === 'refused') {
    return typeof data.reason === 'string' ? { status: data.status, reason: data.reason, tone } : null;
  }
  if (data.status !== 'ok') return null;
  if (typeof data.assetId !== 'string' || typeof data.voice !== 'string' || typeof data.durationMs !== 'number') {
    return null;
  }
  const peaks = Array.isArray(data.peaks) && data.peaks.every((p) => typeof p === 'number') ? (data.peaks as number[]) : [];
  const sounds = Array.isArray(data.sounds)
    ? (data.sounds as ReferenceSound[]).filter(
        (s) => typeof s?.symbol === 'string' && typeof s.startMs === 'number' && typeof s.durationMs === 'number',
      )
    : null;
  return { status: 'ok', assetId: data.assetId, voice: data.voice, durationMs: data.durationMs, peaks, sounds, tone };
}
