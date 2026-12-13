import { Inject, Injectable } from '@nestjs/common';
import { regionAllowed } from '../../access/domain/payer-policy.js';
import { SchemaGuard } from '../../providers/application/schema-guard.js';
import { heardNothingInVoice } from '../../providers/domain/heard-nothing.js';
import { LlmError } from '../../providers/domain/llm-error.js';
import { LLM_PROVIDERS, type LlmProvider } from '../../providers/domain/llm-provider.port.js';
import type { LlmRequest } from '../../providers/domain/llm-request.js';
import type { LlmChunk, LlmResult, LlmUsage } from '../../providers/domain/llm-result.js';
import type { ModelModality } from '../../providers/domain/model-features.js';
import { SPEECH_ASSESSORS, type SpeechAssessor } from '../../providers/domain/speech-assessor.port.js';
import type { SpeechRequest } from '../../providers/domain/speech-request.js';
import type { SpeechResult } from '../../providers/domain/speech-result.js';
import { SPEECH_SYNTHESIZERS, type SpeechSynthesizer } from '../../providers/domain/speech-synthesizer.port.js';
import { billedCharacters, voiceOf, type SynthesisRequest } from '../../providers/domain/synthesis-request.js';
import type { SynthesisResult } from '../../providers/domain/synthesis-result.js';
import { wavDurationMs } from '../../providers/domain/wav.js';
import { BINDING_SOURCE, type IBindingSource } from '../../registry/application/ports/binding.source.js';
import { CREDENTIAL_PRESENCE, type ICredentialPresence } from '../../registry/application/ports/credential-presence.js';
import { REGISTRY_READER, type IRegistryReader, type ModelForCall } from '../../registry/application/ports/registry.reader.js';
import { llmModelRef, speechModelRef, ttsModelRef } from '../../registry/application/model-ref.js';
import { providerReadiness } from '../../registry/application/provider-readiness.js';
import type { AiBinding } from '../../registry/domain/binding.js';
import { meteredCostMicros, type Metered } from '../../registry/domain/cost.js';
import type { AiRegion } from '../../registry/domain/registry.types.js';
import { Result } from '../../../shared/kernel/result.js';
import { CIRCUIT_BREAKER, type ICircuitBreaker } from './ports/circuit-breaker.port.js';

/** The call as an agent states it; output cap, temperature and timeout come from the binding. */
export type GatewayRequest = Omit<LlmRequest, 'maxOutputTokens' | 'temperature' | 'timeoutMs'>;

/**
 * A request, or how to build one from the binding's `promptVersion` — the admin picks the
 * prompt version on the binding, so an agent with versioned prompts cannot build its
 * request before the binding is read.
 */
export type GatewayInput = GatewayRequest | ((promptVersion: string) => GatewayRequest);

/** A recording as a voice capability states it; the timeout comes from the binding (plan 82, step 8). */
export type SpeechGatewayRequest = Omit<SpeechRequest, 'timeoutMs'>;

/** A text to speak as a synthesis capability states it; the timeout comes from the binding (plan 88, step 6b). */
export type SynthesisGatewayRequest = Omit<SynthesisRequest, 'timeoutMs'>;

/**
 * Hears an answer as the model writes it (plan 83, step 9): `text` gets each piece, raw and
 * unchecked — of a structured answer, slices of its JSON. `restart` voids what came so far:
 * that model failed and the fallback starts over. The routed result stays the only checked
 * answer; what the listener heard is a preview of it at best.
 */
export interface AnswerListener {
  text(delta: string): void;
  restart(): void;
}

export type ModelRole = 'primary' | 'fallback';

/** What the access gate allows this call; null regions = any. */
export interface RouteConstraints {
  allowedRegions: AiRegion[] | null;
}

const NO_CONSTRAINTS: RouteConstraints = { allowedRegions: null };

/** Why a model was stepped over without being called. */
export type SkipReason =
  | 'model_missing'
  /** A model of the other modality — the binding check refuses it, stale data does not. */
  | 'wrong_modality'
  /** A speech model that does not list the recording's language; the fallback may (plan 82, step 8). */
  | 'language_not_supported'
  /** A speech model whose `maxAudioSeconds` is shorter than the recording (Azure REST: 30 s, step 9). */
  | 'audio_too_long'
  /** A synthesizer without the voice asked for (plan 88, step 6b). */
  | 'voice_not_supported'
  /** A synthesizer whose `maxCharacters` is shorter than the text. */
  | 'text_too_long'
  /** The provider's region is not one the payer allows. */
  | 'region_not_allowed'
  | 'model_disabled'
  | 'provider_disabled'
  | 'provider_not_configured'
  | 'no_adapter'
  | 'breaker_open';

/**
 * One model of the route, as the ledger keeps it (`ai_calls.attempts`). A called model carries
 * its time and, if it failed, the provider's message (plan 96, step 2: П-14 — what the primary
 * does before the fallback answers). An answer that came back carries its tokens and its cost at
 * the model's price, a refused one too (cut at the output limit) — the platform's loss, never the
 * payer's (П-20); a failure with no answer (timeout, 503) carries neither.
 */
export interface RouteAttempt {
  role: ModelRole;
  modelId: string;
  outcome: 'ok' | 'error' | 'skipped';
  /** Skip reason, or the error code of a failed call. */
  reason: SkipReason | LlmError['code'] | null;
  /** Null for a model stepped over. */
  latencyMs: number | null;
  /** At most `ERROR_MESSAGE_MAX` characters; null unless the call failed. */
  errorMessage: string | null;
  /** Tokens of the answer, when one came back (null for a speech or synthesis answer priced otherwise). */
  usage?: LlmUsage | null;
  /** The answer's cost in micro-units of `currency`; null when the model has no price. */
  costMicros?: number | null;
  currency?: string | null;
}

/** A provider's message is cut to this; it never carries the request's text. */
export const ERROR_MESSAGE_MAX = 200;

/** What each kind of answer is priced by — the ledger's row and the router's attempts use the same. */
export const byTokens = (result: LlmResult): Metered => ({ usage: result.usage, audioMs: null });
export const byAudio = (result: SpeechResult): Metered => ({ usage: null, audioMs: result.audioMs });
// The clip's length is not what a synthesis is priced by: it goes on the ledger as characters only.
export const byCharacters = (result: SynthesisResult): Metered => ({ usage: null, audioMs: null, characters: result.characters });

/** A routed call's answer: `R` is `LlmResult` for a language model, `SpeechResult` for a speech one. */
export interface Routed<R> {
  /** For a language model, checked by `SchemaGuard`: a structured answer is `{ kind: 'structured' }`. */
  result: R;
  model: ModelForCall;
  role: ModelRole;
  binding: AiBinding;
  attempts: RouteAttempt[];
}

export type RouteFailureOf<R> =
  /** No binding, or its switch is off: refused before any model. */
  | { kind: 'disabled'; binding: AiBinding | null; attempts: RouteAttempt[] }
  /** Every model was stepped over; none was called. */
  | { kind: 'unavailable'; binding: AiBinding; attempts: RouteAttempt[] }
  /** Every model sits outside the payer's regions: refused by policy, not an outage. */
  | { kind: 'refused'; code: 'region_not_allowed'; binding: AiBinding; attempts: RouteAttempt[] }
  /**
   * The last model called failed. `raw` is set when it answered but the answer was refused
   * (`invalid_response`, `filtered`) — it was billed, and the ledger needs its usage.
   */
  | {
      kind: 'error';
      error: LlmError;
      model: ModelForCall;
      role: ModelRole;
      binding: AiBinding;
      raw: R | null;
      attempts: RouteAttempt[];
    };

export type RoutedCall = Routed<LlmResult>;
export type RouteFailure = RouteFailureOf<LlmResult>;
export type RoutedSpeech = Routed<SpeechResult>;
export type SpeechRouteFailure = RouteFailureOf<SpeechResult>;
export type RoutedSynthesis = Routed<SynthesisResult>;
export type SynthesisRouteFailure = RouteFailureOf<SynthesisResult>;

/**
 * Why this model cannot take this input although it is of the right modality — a recording's
 * language or length, a text's voice or length — or null. Such a model is stepped over to the
 * fallback like a switched-off one.
 */
type InputFit = (model: ModelForCall) => SkipReason | null;

type Invoke<R> = (model: ModelForCall) => (() => Promise<Result<R, { error: LlmError; raw: R }>>) | null;

/**
 * Binding → primary model; on a retryable error, a switched-off provider or an open
 * breaker → the fallback. An answer that arrived but was refused as retryable — cut at the
 * output limit (plan 91, 1.8-48), or a plain recognizer's empty hearing of a voice (1.8-79) — goes to the fallback too, without counting against the
 * breaker; the ledger then prices the call by the model that answered. A non-retryable error (`auth`, `invalid_request`, a refused
 * answer) is returned as it is: the fallback would only fail the same way or hide a
 * problem an admin must see.
 *
 * Each model gets one attempt with the binding's full timeout; there is no retry on the
 * same model — the fallback is the retry.
 *
 * A model outside the payer's regions is stepped over like a switched-off one, so an
 * EU-only school whose primary is in the US is answered by an EU fallback. When region is
 * the only reason every model was stepped over, the call is refused by policy rather than
 * reported as an outage.
 *
 * A voice capability (plan 82, step 8) takes the same route with a recording — `callSpeech`:
 * only speech models, through the speech adapters, and a model that does not list the
 * recording's language, or takes less audio than the recording is long, is stepped over to the
 * fallback like a switched-off one.
 *
 * A synthesis capability (plan 88, step 6b) takes it with a text — `callSynthesis`: only `tts`
 * models; one without the language or the voice asked for, or that takes fewer characters than
 * the text has, is stepped over the same way.
 */
@Injectable()
export class ModelRouter {
  constructor(
    @Inject(BINDING_SOURCE) private readonly bindings: IBindingSource,
    @Inject(REGISTRY_READER) private readonly registry: IRegistryReader,
    @Inject(CREDENTIAL_PRESENCE) private readonly credentials: ICredentialPresence,
    @Inject(LLM_PROVIDERS) private readonly providers: LlmProvider[],
    @Inject(CIRCUIT_BREAKER) private readonly breaker: ICircuitBreaker,
    private readonly guard: SchemaGuard,
    @Inject(SPEECH_ASSESSORS) private readonly assessors: SpeechAssessor[] = [],
    @Inject(SPEECH_SYNTHESIZERS) private readonly synthesizers: SpeechSynthesizer[] = [],
  ) {}

  /** With a `listener`, each model is asked through its adapter's `stream` and the answer's text is passed on as it comes. */
  async call(
    capability: string,
    input: GatewayInput,
    constraints: RouteConstraints = NO_CONSTRAINTS,
    listener?: AnswerListener,
  ): Promise<Result<RoutedCall, RouteFailure>> {
    const binding = await this.bindings.get(capability);
    if (!binding || !binding.enabled) return Result.fail({ kind: 'disabled', binding, attempts: [] });

    const call = typeof input === 'function' ? input(binding.promptVersion) : input;
    const request: LlmRequest = {
      ...call,
      maxOutputTokens: binding.maxOutputTokens,
      timeoutMs: binding.timeoutMs,
      ...(binding.temperature !== null ? { temperature: binding.temperature } : {}),
    };
    const hear = listener ? hearing(listener) : null;
    return this.route<LlmResult>(binding, 'llm', constraints, byTokens, (model) => {
      const adapter = this.providers.find((p) => p.kind === model.provider.kind);
      const ref = llmModelRef(model);
      if (!adapter || !ref) return null;
      return async () => {
        const raw = hear ? await hear(adapter.stream(request, ref)) : await adapter.complete(request, ref);
        const checked = this.guard.check(raw, request);
        return checked.isFail ? Result.fail({ error: checked.error, raw }) : Result.ok(checked.value);
      };
    });
  }

  /** A recording to a voice capability's speech models (plan 82, step 8). */
  async callSpeech(
    capability: string,
    input: SpeechGatewayRequest,
    constraints: RouteConstraints = NO_CONSTRAINTS,
  ): Promise<Result<RoutedSpeech, SpeechRouteFailure>> {
    const binding = await this.bindings.get(capability);
    if (!binding || !binding.enabled) return Result.fail({ kind: 'disabled', binding, attempts: [] });

    const request: SpeechRequest = { ...input, timeoutMs: binding.timeoutMs };
    const invoke: Invoke<SpeechResult> = (model) => {
      const adapter = this.assessors.find((a) => a.kind === model.provider.kind);
      const ref = speechModelRef(model);
      if (!adapter || !ref) return null;
      return async () => {
        const heard = await adapter.assess(request, ref);
        // Answered, so billed, but no hearing (1.8-79): the fallback is asked, as for a cut answer.
        if (heardNothingInVoice(heard, request, ref.features)) {
          const error = new LlmError('invalid_response', 'Heard no word in a recording with a voice in it', { retryable: true });
          return Result.fail({ error, raw: heard });
        }
        return Result.ok(heard);
      };
    };
    // Null = not a readable WAV: the adapter refuses it.
    const audioMs = wavDurationMs(request.audio.data);
    const fit: InputFit = ({ model }) => {
      if (model.modality !== 'speech') return null;
      if (!model.features.languages.includes(request.language)) return 'language_not_supported';
      if (audioMs !== null && audioMs > model.features.maxAudioSeconds * 1000) return 'audio_too_long';
      return null;
    };
    return this.route(binding, 'speech', constraints, byAudio, invoke, fit);
  }

  /** A text to a synthesis capability's synthesizers (plan 88, step 6b). */
  async callSynthesis(
    capability: string,
    input: SynthesisGatewayRequest,
    constraints: RouteConstraints = NO_CONSTRAINTS,
  ): Promise<Result<RoutedSynthesis, SynthesisRouteFailure>> {
    const binding = await this.bindings.get(capability);
    if (!binding || !binding.enabled) return Result.fail({ kind: 'disabled', binding, attempts: [] });

    const request: SynthesisRequest = { ...input, timeoutMs: binding.timeoutMs };
    const invoke: Invoke<SynthesisResult> = (model) => {
      const adapter = this.synthesizers.find((s) => s.kind === model.provider.kind);
      const ref = ttsModelRef(model);
      if (!adapter || !ref) return null;
      return async () => Result.ok(await adapter.synthesize(request, ref));
    };
    const characters = billedCharacters(request.text);
    const fit: InputFit = ({ model }) => {
      if (model.modality !== 'tts') return null;
      if (!model.features.languages.includes(request.language)) return 'language_not_supported';
      if (!voiceOf(model.features, request.language, request.voice)) return 'voice_not_supported';
      if (characters > model.features.maxCharacters) return 'text_too_long';
      return null;
    };
    return this.route(binding, 'tts', constraints, byCharacters, invoke, fit);
  }

  /**
   * The voices a synthesis capability's models speak `language` with, the primary's first, each
   * once (plan 88, step 6b.2): what a caller may try one after another. Empty when the capability
   * is unbound or off, or no model of it has the language.
   */
  async voicesOf(capability: string, language: string): Promise<string[]> {
    const binding = await this.bindings.get(capability);
    if (!binding || !binding.enabled) return [];
    const voices: string[] = [];
    for (const modelId of [binding.primaryModelId, binding.fallbackModelId]) {
      if (!modelId) continue;
      const model = (await this.registry.getModelForCall(modelId, new Date()))?.model;
      if (model?.modality !== 'tts' || !model.features.languages.includes(language)) continue;
      for (const voice of model.features.voices[language] ?? []) if (!voices.includes(voice)) voices.push(voice);
    }
    return voices;
  }

  /**
   * Primary, then fallback. `invoke` gives null when no adapter takes the model, else the call:
   * it rejects with an `LlmError` when the provider failed, and fails when the answer came but
   * was refused.
   */
  private async route<R>(
    binding: AiBinding,
    modality: ModelModality,
    constraints: RouteConstraints,
    meter: (result: R) => Metered,
    invoke: Invoke<R>,
    fit: InputFit | null = null,
  ): Promise<Result<Routed<R>, RouteFailureOf<R>>> {
    const candidates: Array<{ role: ModelRole; modelId: string }> = [{ role: 'primary', modelId: binding.primaryModelId }];
    if (binding.fallbackModelId) candidates.push({ role: 'fallback', modelId: binding.fallbackModelId });

    const attempts: RouteAttempt[] = [];
    let lastRetryable: { error: LlmError; model: ModelForCall; role: ModelRole; raw: R | null } | null = null;

    for (const { role, modelId } of candidates) {
      const model = await this.registry.getModelForCall(modelId, new Date());
      const skip = await this.skipReason(model, modality, constraints, fit);
      const called = !skip && model ? invoke(model) : null;
      if (!model || !called) {
        attempts.push({ role, modelId, outcome: 'skipped', reason: skip ?? 'no_adapter', latencyMs: null, errorMessage: null });
        continue;
      }

      const startedAt = Date.now();
      let answer: Result<R, { error: LlmError; raw: R }>;
      try {
        answer = await called();
      } catch (err) {
        if (!(err instanceof LlmError)) throw err;
        attempts.push({ role, modelId, outcome: 'error', reason: err.code, latencyMs: Date.now() - startedAt, errorMessage: shortMessage(err) });
        if (!err.retryable) return Result.fail({ kind: 'error', error: err, model, role, binding, raw: null, attempts });
        await this.breaker.recordFailure(modelId, err.retryAfterMs);
        lastRetryable = { error: err, model, role, raw: null };
        continue;
      }

      const latencyMs = Date.now() - startedAt;
      await this.breaker.recordSuccess(modelId);
      if (answer.isFail) {
        attempts.push({
          role,
          modelId,
          outcome: 'error',
          reason: answer.error.error.code,
          latencyMs,
          errorMessage: shortMessage(answer.error.error),
          ...priced(meter(answer.error.raw), model),
        });
        // A cut answer (1.8-48) or an empty hearing of a voice (1.8-79): the model is healthy, the fallback is asked.
        if (answer.error.error.retryable) {
          lastRetryable = { ...answer.error, model, role };
          continue;
        }
        return Result.fail({ kind: 'error', error: answer.error.error, model, role, binding, raw: answer.error.raw, attempts });
      }
      attempts.push({ role, modelId, outcome: 'ok', reason: null, latencyMs, errorMessage: null, ...priced(meter(answer.value), model) });
      return Result.ok({ result: answer.value, model, role, binding, attempts });
    }

    if (lastRetryable) return Result.fail({ kind: 'error', ...lastRetryable, binding, attempts });
    if (attempts.every((a) => a.reason === 'region_not_allowed')) {
      return Result.fail({ kind: 'refused', code: 'region_not_allowed', binding, attempts });
    }
    return Result.fail({ kind: 'unavailable', binding, attempts });
  }

  private async skipReason(
    model: ModelForCall | null,
    modality: ModelModality,
    constraints: RouteConstraints,
    fit: InputFit | null,
  ): Promise<SkipReason | null> {
    if (!model) return 'model_missing';
    if (model.model.modality !== modality) return 'wrong_modality';
    if (!regionAllowed(constraints, model.provider.region)) return 'region_not_allowed';
    if (model.model.status === 'disabled') return 'model_disabled';
    if (!model.provider.enabled) return 'provider_disabled';
    if (!providerReadiness(model.provider, this.credentials).configured) return 'provider_not_configured';
    const unfit = fit?.(model) ?? null;
    if (unfit) return unfit;
    if (await this.breaker.isOpen(model.model.id)) return 'breaker_open';
    return null;
  }
}

function shortMessage(error: LlmError): string {
  return error.message.length > ERROR_MESSAGE_MAX ? `${error.message.slice(0, ERROR_MESSAGE_MAX - 1)}…` : error.message;
}

/** An answer's tokens and cost at its model's price, for its attempt. */
function priced(metered: Metered, model: ModelForCall): Pick<RouteAttempt, 'usage' | 'costMicros' | 'currency'> {
  const price = model.currentPrice;
  return {
    usage: metered.usage,
    costMicros: price ? meteredCostMicros(metered, price) : null,
    currency: price?.currency ?? null,
  };
}

/**
 * Reads a model's stream to its result, passing the answer's text to the listener. The listener
 * is told to restart before a model that follows one which had already spoken — the fallback.
 */
function hearing(listener: AnswerListener): (chunks: AsyncIterable<LlmChunk>) => Promise<LlmResult> {
  let spoke = false;
  return async (chunks) => {
    if (spoke) {
      spoke = false;
      listener.restart();
    }
    for await (const chunk of chunks) {
      if (chunk.type === 'text_delta') {
        spoke = true;
        listener.text(chunk.text);
      } else if (chunk.type === 'done') {
        return chunk.result;
      }
    }
    throw new LlmError('unavailable', 'The stream ended without a result');
  };
}
