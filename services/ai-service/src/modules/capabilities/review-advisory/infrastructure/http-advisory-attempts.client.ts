import type { DraftWriteMeta, ReviewSubjectResult } from '../../review-draft/application/ports/review-attempts.client.js';
import type { SpeechSubjectResult } from '../../speech-review/domain/speech-subject.js';
import type { AdvisoryToWrite, IAdvisoryAttemptsClient } from '../application/ports/advisory-attempts.client.js';

/**
 * exercise-engine's internal routes for an advisory review (`x-internal-token`). Every path
 * carries the `/api/v1` prefix — without it the engine answers 404, which reads as "no such attempt".
 */
export class HttpAdvisoryAttemptsClient implements IAdvisoryAttemptsClient {
  constructor(
    private readonly baseUrl: string,
    private readonly internalToken: string,
    private readonly timeoutMs = 5_000,
  ) {}

  getSubject(attemptId: string): Promise<ReviewSubjectResult | null> {
    return this.subject<ReviewSubjectResult>(attemptId, 'review_advisory');
  }

  getSpeechSubject(attemptId: string): Promise<SpeechSubjectResult | null> {
    return this.subject<SpeechSubjectResult>(attemptId, 'speech_review');
  }

  async putAdvisory(
    attemptId: string,
    advisory: AdvisoryToWrite,
    meta: DraftWriteMeta | null,
  ): Promise<{ written: true } | { written: false; code: string }> {
    const body =
      advisory.status === 'ready'
        ? {
            status: 'ready',
            items: advisory.items,
            summary: advisory.summary,
            marks: advisory.marks,
            verdict: advisory.verdict,
            ...('speech' in advisory ? { speech: advisory.speech } : {}),
            ...('speechMarks' in advisory ? { speechMarks: advisory.speechMarks } : {}),
            ...meta,
          }
        : advisory.status === 'failed'
          ? { status: 'failed', errorCode: advisory.errorCode, ...meta }
          : { status: 'refused', reason: advisory.reason, availableAt: advisory.availableAt?.toISOString() ?? null, ...meta };
    const res = await fetch(new URL(`/api/v1/internal/attempts/${attemptId}/ai-advisory`, this.baseUrl), {
      method: 'PUT',
      headers: { ...this.headers(), 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (res.ok) return { written: true };
    // 409 (another write landed first) and 503 are worth the retry a throw brings.
    // A 400 is a body the engine cannot read: sent again it reads no better, and the learner would wait for nothing.
    if (res.status === 400 || res.status === 404 || res.status === 422) return { written: false, code: await refusalCode(res) };
    throw new Error(`exercise-engine answered ${res.status} to the advisory review of ${attemptId}`);
  }

  private async subject<T>(attemptId: string, capability: string): Promise<T | null> {
    const url = new URL(`/api/v1/internal/attempts/${attemptId}/ai-review-subject`, this.baseUrl);
    url.searchParams.set('capability', capability);
    const res = await fetch(url, { headers: this.headers(), signal: AbortSignal.timeout(this.timeoutMs) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`exercise-engine answered ${res.status} for the ${capability} subject of ${attemptId}`);
    return (await res.json()) as T;
  }

  private headers(): Record<string, string> {
    return { 'x-internal-token': this.internalToken, accept: 'application/json' };
  }
}

async function refusalCode(res: Response): Promise<string> {
  const answer = (await res.json().catch(() => ({}))) as { code?: unknown };
  return typeof answer.code === 'string' ? answer.code : `HTTP_${res.status}`;
}
