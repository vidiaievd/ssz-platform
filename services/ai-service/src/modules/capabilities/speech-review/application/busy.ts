import type { GatewayCallOf } from '../../../gateway/application/ai-gateway.js';
import type { LlmErrorCode } from '../../../providers/domain/llm-error.js';

/**
 * Pauses before asking a busy model again; a token for tests. The whisper sidecar hears one
 * recording at a time and turns away what does not fit its line, Azure's free tier answers a burst
 * with 429. Nobody watches a spinner here — the work is handed in — so waiting beats giving the
 * review up.
 */
export const SPEECH_REVIEW_WAITS_MS = Symbol('SPEECH_REVIEW_WAITS_MS');
export const DEFAULT_WAITS_MS = [3_000, 5_000, 10_000, 15_000, 30_000];

/** Failures that pass by themselves. A timeout is not one: the same work would take as long again. */
const PASSING: ReadonlySet<LlmErrorCode> = new Set<LlmErrorCode>(['overloaded', 'rate_limited', 'unavailable']);

/** Whether the model may well answer a little later: it, or its breaker, turned the call away. */
export function busy<R>({ routed }: GatewayCallOf<R>): boolean {
  if (routed.isOk) return false;
  const failure = routed.error;
  if (failure.kind === 'error') return PASSING.has(failure.error.code);
  return failure.kind === 'unavailable' && failure.attempts.some((a) => a.reason === 'breaker_open');
}
