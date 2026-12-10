import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '../../config/configuration.js';
import type {
  ClipSpan,
  IReferenceSynthesizer,
  ReferenceSynthesis,
  ReferenceTry,
  TonemeMeasure,
  WordAloneSound,
  WordAloneSynthesis,
} from '../../shared/application/ports/reference-synthesizer.port.js';

/** What ai-service answers on `POST /api/v1/internal/reference-clips` (plan 88, step 6b.2). */
interface ReferenceClipResponse {
  status?: unknown;
  clip?: {
    wav?: unknown;
    audioMs?: unknown;
    voice?: unknown;
    sentence?: unknown;
    word?: unknown;
    stressedVowel?: unknown;
  };
  tone?: unknown;
  reason?: unknown;
  errorCode?: unknown;
  tries?: unknown;
}

/**
 * ai-service's self-checked reference synthesis, behind `x-internal-token` (the shared internal
 * token). The path carries ai-service's `/api/v1` prefix. Every answer is a 200; `failed` — a
 * model or the pitch tracker did not answer — is thrown like an unreachable service.
 */
@Injectable()
export class HttpReferenceSynthesizer implements IReferenceSynthesizer {
  readonly provider = 'ai-service';
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly token: string;

  constructor(config: ConfigService<AppConfig>) {
    const ai = config.get<AppConfig['aiService']>('aiService')!;
    this.baseUrl = ai.baseUrl.replace(/\/+$/, '');
    this.timeoutMs = ai.timeoutMs;
    this.token = config.get<string>('internalServiceToken' as never)!;
  }

  async reference(word: string, lang: string): Promise<ReferenceSynthesis> {
    const res = await fetch(`${this.baseUrl}/api/v1/internal/reference-clips`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-internal-token': this.token },
      body: JSON.stringify({ language: lang, word }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`ai-service responded ${res.status}`);
    return readAnswer((await res.json()) as ReferenceClipResponse);
  }

  async wordAlone(
    word: string,
    lang: string,
    voice: string,
    options: { checkTone?: boolean } = {},
  ): Promise<WordAloneSynthesis> {
    const res = await fetch(`${this.baseUrl}/api/v1/internal/reference-clips/word`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-internal-token': this.token },
      body: JSON.stringify({ language: lang, word, voice, ...(options.checkTone ? { checkTone: true } : {}) }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`ai-service responded ${res.status}`);
    return readWordAnswer((await res.json()) as WordClipResponse);
  }
}

/** What ai-service answers on `POST /api/v1/internal/reference-clips/word` (plan 86, step 4z.2). */
interface WordClipResponse {
  status?: unknown;
  clip?: {
    wav?: unknown;
    audioMs?: unknown;
    voice?: unknown;
    accuracy?: unknown;
    sounds?: unknown;
    tone?: unknown;
    measure?: unknown;
  };
  voice?: unknown;
  accuracy?: unknown;
  reason?: unknown;
  tone?: unknown;
  measure?: unknown;
  errorCode?: unknown;
}

const toneOf = (value: unknown): 1 | 2 | null => (value === 1 || value === 2 ? value : null);

function measureOf(value: unknown): TonemeMeasure | null {
  if (value === null || typeof value !== 'object') return null;
  const m = value as Record<string, unknown>;
  if (typeof m.onset !== 'number' || typeof m.post !== 'number' || typeof m.score !== 'number') return null;
  return { onset: m.onset, post: m.post, score: m.score, tone: toneOf(m.tone) };
}

/** The clip's sounds; null when absent or any one of them is malformed — half a list is no list. */
function soundsOf(value: unknown): WordAloneSound[] | null {
  if (!Array.isArray(value)) return null;
  const sounds: WordAloneSound[] = [];
  for (const s of value as unknown[]) {
    const sound = s as Record<string, unknown> | null;
    if (
      !sound ||
      typeof sound.symbol !== 'string' ||
      typeof sound.startMs !== 'number' ||
      typeof sound.durationMs !== 'number'
    ) {
      return null;
    }
    sounds.push({
      symbol: sound.symbol,
      startMs: sound.startMs,
      durationMs: sound.durationMs,
      ...(typeof sound.syllable === 'number' ? { syllable: sound.syllable } : {}),
      ...(typeof sound.atomRef === 'string' ? { atomRef: sound.atomRef } : {}),
    });
  }
  return sounds;
}

/** Exported for tests. */
export function readWordAnswer(body: WordClipResponse): WordAloneSynthesis {
  switch (body.status) {
    case 'ok': {
      const clip = body.clip;
      if (!clip || typeof clip.wav !== 'string' || typeof clip.voice !== 'string') {
        throw new Error('ai-service answered ok without a clip');
      }
      return {
        status: 'ok',
        clip: {
          wav: Buffer.from(clip.wav, 'base64'),
          audioMs: Number(clip.audioMs),
          voice: clip.voice,
          accuracy: Number(clip.accuracy),
          sounds: soundsOf(clip.sounds),
          tone: toneOf(clip.tone),
          measure: measureOf(clip.measure),
        },
      };
    }
    case 'rejected':
      return {
        status: 'rejected',
        // An older ai-service named no reason: it rejected only what it did not hear.
        reason: typeof body.reason === 'string' ? body.reason : 'not_heard',
        voice: String(body.voice),
        accuracy: typeof body.accuracy === 'number' ? body.accuracy : null,
        tone: toneOf(body.tone),
        measure: measureOf(body.measure),
      };
    case 'refused':
      return { status: 'refused', reason: String(body.reason) };
    default:
      throw new Error(`ai-service could not make the clip: ${String(body.errorCode ?? body.status)}`);
  }
}

/** Exported for tests. */
export function readAnswer(body: ReferenceClipResponse): ReferenceSynthesis {
  const tone = body.tone === 1 || body.tone === 2 ? body.tone : null;
  const tries = Array.isArray(body.tries) ? (body.tries as ReferenceTry[]) : [];
  switch (body.status) {
    case 'ok': {
      const clip = body.clip;
      const word = spanOf(clip?.word);
      if (!clip || typeof clip.wav !== 'string' || typeof clip.voice !== 'string' || !word) {
        throw new Error('ai-service answered ok without a clip');
      }
      return {
        status: 'ok',
        tone,
        tries,
        clip: {
          wav: Buffer.from(clip.wav, 'base64'),
          audioMs: Number(clip.audioMs),
          voice: clip.voice,
          sentence: String(clip.sentence),
          word,
          stressedVowel: spanOf(clip.stressedVowel),
        },
      };
    }
    case 'rejected':
      return { status: 'rejected', tone, tries };
    case 'refused':
      return { status: 'refused', reason: String(body.reason) };
    default:
      throw new Error(
        `ai-service could not make the clip: ${String(body.errorCode ?? body.status)}`,
      );
  }
}

function spanOf(value: unknown): ClipSpan | null {
  const span = value as Partial<ClipSpan> | null | undefined;
  return span && typeof span.startMs === 'number' && typeof span.endMs === 'number'
    ? { startMs: span.startMs, endMs: span.endMs }
    : null;
}
