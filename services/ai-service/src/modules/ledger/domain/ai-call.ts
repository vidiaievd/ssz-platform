import type { AiCallOutcome, AiPayerType } from '@ssz/contracts';
import type { LlmUsage } from '../../providers/domain/llm-result.js';

export type { AiCallOutcome, AiPayerType };

/** Who pays and who acted — settled by the caller, never taken from the client. */
export interface CallContext {
  payer: { type: AiPayerType; id: string };
  actor: { userId: string; role: string | null } | null;
  /** Where the call came from: `admin_diagnostic`, `admin_model_test`, an agent's screen. */
  surface: string;
  /**
   * What a rehearsal was about (plan 84, step 3) — the exercise, and the check its calls
   * belong to — so its limits can be counted from the ledger. Absent for every other call.
   */
  subject?: { exerciseId: string; checkId: string } | null;
}

/** The model a call reached; null on the record when none was called. */
export interface CalledModel {
  providerId: string;
  providerCode: string;
  modelId: string;
  providerModelId: string;
}

/**
 * One route step, as the router reports it. No text of the request or the answer. Rows written
 * before plan 96 (step 2) carry only the first four fields.
 */
export interface CallAttempt {
  role: 'primary' | 'fallback';
  modelId: string;
  outcome: 'ok' | 'error' | 'skipped';
  reason: string | null;
  /** How long the model took to answer or fail; null for a model stepped over. */
  latencyMs?: number | null;
  /** The provider's (or the schema check's) message for a failed attempt, at most 200 characters. */
  errorMessage?: string | null;
  /**
   * Tokens of an answer that came back — kept for a refused one too (cut at the output limit), so
   * the platform sees what it paid for (П-20). Absent when nothing came back (timeout, 503).
   */
  usage?: LlmUsage | null;
  /** This attempt's cost at its model's price, in micro-units; null when the model has no price. Absent with `usage`. */
  costMicros?: number | null;
  currency?: string | null;
}

/** One ledger row: everything about a gateway call except its texts. */
export interface AiCallRecord {
  id: string;
  capability: string;
  context: CallContext;
  model: CalledModel | null;
  promptVersion: string | null;
  usage: LlmUsage | null;
  /** Audio a speech model took, in ms; null for language models (plan 82, step 3). */
  audioMs: number | null;
  /** Characters a synthesizer spoke; null for every other model (plan 88, step 6b). */
  characters: number | null;
  /** Null when the model had no price in effect (or nothing was called — then 0). */
  cost: { micros: number; currency: string } | null;
  /** Decimal string; null when the cost is unknown. */
  credits: string | null;
  latencyMs: number;
  outcome: AiCallOutcome;
  errorCode: string | null;
  fallbackUsed: boolean;
  attempts: CallAttempt[];
  createdAt: Date;
}
