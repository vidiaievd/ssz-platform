import { SchemaGuard } from '../../providers/application/schema-guard.js';
import { LlmError } from '../../providers/domain/llm-error.js';
import type { LlmProvider } from '../../providers/domain/llm-provider.port.js';
import type { LlmChunk } from '../../providers/domain/llm-result.js';
import type { ModelFeatures, ProviderKind } from '../../providers/domain/model-features.js';
import { FakeLlmProvider } from '../../providers/infrastructure/fake/fake-llm.provider.js';
import { FakeSpeechAssessor } from '../../providers/infrastructure/fake/fake-speech.assessor.js';
import { FakeSpeechSynthesizer } from '../../providers/infrastructure/fake/fake-speech.synthesizer.js';
import { levelledWav, silentWav } from '../../providers/domain/wav.fixture.js';
import type { ModelForCall } from '../../registry/application/ports/registry.reader.js';
import type { AiBinding } from '../../registry/domain/binding.js';
import type { AiRegion } from '../../registry/domain/registry.types.js';
import { ModelRouter, type GatewayRequest, type SpeechGatewayRequest, type SynthesisGatewayRequest } from './model-router.js';
import type { ICircuitBreaker } from './ports/circuit-breaker.port.js';

const features: ModelFeatures = {
  structuredOutput: 'native',
  tools: true,
  streaming: true,
  vision: false,
  audioIn: false,
  batch: false,
  promptCache: false,
  contextWindow: 100_000,
  maxOutput: 8_000,
};

function model(
  id: string,
  over: {
    providerModelId?: string;
    enabled?: boolean;
    status?: 'active' | 'disabled';
    kind?: ProviderKind;
    credentialRef?: string;
    region?: AiRegion;
  } = {},
): ModelForCall {
  return {
    model: {
      id,
      providerId: `p-${id}`,
      providerCode: 'fake',
      providerModelId: over.providerModelId ?? 'fake',
      displayName: id,
      modality: 'llm',
      features,
      status: over.status ?? 'active',
    },
    provider: {
      id: `p-${id}`,
      code: `prov-${id}`,
      kind: over.kind ?? 'fake',
      displayName: id,
      baseUrl: null,
      apiVersion: null,
      credentialRef: over.credentialRef ?? null,
      region: over.region ?? 'local',
      enabled: over.enabled ?? true,
    },
    currentPrice: null,
  };
}

const binding = (over: Partial<AiBinding> = {}): AiBinding => ({
  capability: 'diagnostic',
  primaryModelId: 'primary',
  fallbackModelId: 'fallback',
  maxOutputTokens: 512,
  temperature: null,
  timeoutMs: 5_000,
  promptVersion: 'diagnostic@1',
  enabled: true,
  version: 1,
  updatedBy: 'admin',
  updatedAt: new Date(),
  ...over,
});

class MemoryBreaker implements ICircuitBreaker {
  readonly open = new Set<string>();
  readonly failures: Array<{ key: string; retryAfterMs?: number }> = [];
  readonly successes: string[] = [];
  async isOpen(key: string) {
    return this.open.has(key);
  }
  async recordFailure(key: string, retryAfterMs?: number) {
    this.failures.push({ key, retryAfterMs });
  }
  async recordSuccess(key: string) {
    this.successes.push(key);
  }
}

const CALL: GatewayRequest = {
  system: 'echo',
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'ping' }] }],
  responseSchema: { name: 'echo', schema: { type: 'object', required: ['echo'], properties: { echo: { type: 'string' } } } },
};

function setup(opts: { binding: AiBinding | null; models: ModelForCall[]; providers?: LlmProvider[]; keySet?: boolean }) {
  const breaker = new MemoryBreaker();
  const byId = new Map(opts.models.map((m) => [m.model.id, m]));
  const router = new ModelRouter(
    { get: async () => opts.binding },
    { getModelForCall: async (id: string) => byId.get(id) ?? null } as never,
    { isSet: () => opts.keySet ?? false },
    opts.providers ?? [new FakeLlmProvider()],
    breaker,
    new SchemaGuard(),
    [new FakeSpeechAssessor()],
    [new FakeSpeechSynthesizer()],
  );
  return { router, breaker };
}

describe('ModelRouter', () => {
  it('answers from the primary when it works, without touching the fallback', async () => {
    const { router, breaker } = setup({ binding: binding(), models: [model('primary'), model('fallback')] });
    const routed = await router.call('diagnostic', CALL);
    expect(routed.isOk).toBe(true);
    expect(routed.value.role).toBe('primary');
    expect(routed.value.result.output.kind).toBe('structured');
    expect(routed.value.attempts).toMatchObject([{ role: 'primary', modelId: 'primary', outcome: 'ok', reason: null, errorMessage: null }]);
    expect(routed.value.attempts[0]!.latencyMs).toEqual(expect.any(Number));
    expect(breaker.successes).toEqual(['primary']);
  });

  it('steps over a speech model a stale binding points at, to the fallback', async () => {
    const stale = model('primary');
    const recognizer: ModelForCall = {
      ...stale,
      model: { ...stale.model, modality: 'speech', features: { languages: ['nb'], wordTimings: true, pronunciation: false, maxAudioSeconds: 60 } },
    };
    const { router } = setup({ binding: binding(), models: [recognizer, model('fallback')] });
    const routed = await router.call('diagnostic', CALL);
    expect(routed.isOk).toBe(true);
    expect(routed.value.role).toBe('fallback');
    expect(routed.value.attempts[0]).toEqual({ role: 'primary', modelId: 'primary', outcome: 'skipped', reason: 'wrong_modality' , latencyMs: null, errorMessage: null });
  });

  it('switches to the fallback on a retryable error and counts it against the primary', async () => {
    const { router, breaker } = setup({
      binding: binding(),
      models: [model('primary', { providerModelId: 'fake-rate-limited' }), model('fallback')],
    });
    const routed = await router.call('diagnostic', CALL);
    expect(routed.isOk).toBe(true);
    expect(routed.value.role).toBe('fallback');
    expect(routed.value.attempts.map((a) => [a.role, a.outcome, a.reason])).toEqual([
      ['primary', 'error', 'rate_limited'],
      ['fallback', 'ok', null],
    ]);
    expect(breaker.failures.map((f) => f.key)).toEqual(['primary']);
  });

  it('does not switch on a non-retryable error', async () => {
    const { router, breaker } = setup({
      binding: binding(),
      models: [model('primary', { providerModelId: 'fake-auth' }), model('fallback')],
    });
    const routed = await router.call('diagnostic', CALL);
    expect(routed.isFail).toBe(true);
    const failure = routed.error;
    expect(failure.kind).toBe('error');
    if (failure.kind !== 'error') return;
    expect(failure.error.code).toBe('auth');
    expect(failure.role).toBe('primary');
    expect(failure.attempts).toHaveLength(1);
    expect(breaker.failures).toEqual([]);
  });

  it('does not switch on an answer that fails the schema, and keeps it for the ledger', async () => {
    const { router } = setup({
      binding: binding(),
      models: [model('primary', { providerModelId: 'fake-invalid-schema' }), model('fallback')],
    });
    const failure = (await router.call('diagnostic', CALL)).error;
    expect(failure.kind).toBe('error');
    if (failure.kind !== 'error') return;
    expect(failure.error.code).toBe('invalid_response');
    expect(failure.raw?.usage.input).toBeGreaterThan(0);
  });

  describe('an answer cut at the output limit (1.8-48)', () => {
    const truncated = (kind: ProviderKind): LlmProvider => ({
      kind,
      complete: async () => ({
        output: { kind: 'text', text: '{"ech' },
        stop: 'length',
        usage: { input: 900, output: 512, cacheRead: 0, cacheWrite: 0 },
        providerRequestId: 'cut',
        latencyMs: 15_000,
      }),
      stream: () => {
        throw new Error('unused');
      },
    });

    it('goes to the fallback, without counting against the primary breaker', async () => {
      const { router, breaker } = setup({
        binding: binding(),
        models: [model('primary', { kind: 'anthropic' }), model('fallback')],
        providers: [truncated('anthropic'), new FakeLlmProvider()],
      });
      const routed = await router.call('diagnostic', CALL);
      expect(routed.isOk).toBe(true);
      expect(routed.value.role).toBe('fallback');
      expect(routed.value.attempts.map((a) => [a.role, a.outcome, a.reason])).toEqual([
        ['primary', 'error', 'invalid_response'],
        ['fallback', 'ok', null],
      ]);
      expect(breaker.failures).toEqual([]);
      expect(breaker.successes).toEqual(['primary', 'fallback']);
    });

    it('without a fallback fails as invalid_response and keeps the cut answer for the ledger', async () => {
      const { router } = setup({
        binding: binding({ fallbackModelId: null }),
        models: [model('primary', { kind: 'anthropic' })],
        providers: [truncated('anthropic')],
      });
      const failure = (await router.call('diagnostic', CALL)).error;
      expect(failure.kind).toBe('error');
      if (failure.kind !== 'error') return;
      expect(failure.error.code).toBe('invalid_response');
      expect(failure.role).toBe('primary');
      expect(failure.raw?.usage.output).toBe(512);
    });

    it("reports the fallback's failure when the fallback is cut too", async () => {
      const { router } = setup({
        binding: binding(),
        models: [model('primary', { kind: 'anthropic' }), model('fallback', { kind: 'google' })],
        providers: [truncated('anthropic'), truncated('google')],
      });
      const failure = (await router.call('diagnostic', CALL)).error;
      if (failure.kind !== 'error') throw new Error(failure.kind);
      expect(failure.role).toBe('fallback');
      expect(failure.raw?.providerRequestId).toBe('cut');
      expect(failure.attempts).toHaveLength(2);
    });
  });

  it.each([
    ['provider_disabled', model('primary', { enabled: false })],
    ['model_disabled', model('primary', { status: 'disabled' })],
    ['provider_not_configured', model('primary', { credentialRef: 'SOME_KEY' })],
    ['no_adapter', model('primary', { kind: 'anthropic' })],
  ])('steps over a primary that is %s', async (reason, primary) => {
    const { router } = setup({ binding: binding(), models: [primary, model('fallback')] });
    const routed = await router.call('diagnostic', CALL);
    expect(routed.isOk).toBe(true);
    expect(routed.value.role).toBe('fallback');
    expect(routed.value.attempts[0]).toEqual({ role: 'primary', modelId: 'primary', outcome: 'skipped', reason, latencyMs: null, errorMessage: null });
  });

  it('goes straight to the fallback while the primary breaker is open', async () => {
    const { router, breaker } = setup({ binding: binding(), models: [model('primary'), model('fallback')] });
    breaker.open.add('primary');
    const routed = await router.call('diagnostic', CALL);
    expect(routed.value.role).toBe('fallback');
    expect(routed.value.attempts[0]!.reason).toBe('breaker_open');
  });

  it('passes the provider retry-after to the breaker', async () => {
    const limited: LlmProvider = {
      kind: 'anthropic',
      complete: async () => {
        throw new LlmError('rate_limited', 'slow down', { retryAfterMs: 20_000 });
      },
      stream: () => {
        throw new Error('unused');
      },
    };
    const { router, breaker } = setup({
      binding: binding(),
      models: [model('primary', { kind: 'anthropic' }), model('fallback')],
      providers: [limited, new FakeLlmProvider()],
    });
    expect((await router.call('diagnostic', CALL)).value.role).toBe('fallback');
    expect(breaker.failures).toEqual([{ key: 'primary', retryAfterMs: 20_000 }]);
  });

  it('reports the fallback error when both fail retryably', async () => {
    const { router } = setup({
      binding: binding(),
      models: [model('primary', { providerModelId: 'fake-rate-limited' }), model('fallback', { providerModelId: 'fake-overloaded' })],
    });
    const failure = (await router.call('diagnostic', CALL)).error;
    expect(failure.kind).toBe('error');
    if (failure.kind !== 'error') return;
    expect(failure.role).toBe('fallback');
    expect(failure.error.code).toBe('overloaded');
    expect(failure.attempts).toHaveLength(2);
  });

  it('is unavailable when no model could be called', async () => {
    const { router } = setup({
      binding: binding({ fallbackModelId: null }),
      models: [model('primary', { enabled: false })],
    });
    const failure = (await router.call('diagnostic', CALL)).error;
    expect(failure.kind).toBe('unavailable');
    expect(failure.attempts).toEqual([{ role: 'primary', modelId: 'primary', outcome: 'skipped', reason: 'provider_disabled', latencyMs: null, errorMessage: null }]);
  });

  it('refuses an unbound or switched-off capability without calling anything', async () => {
    for (const b of [null, binding({ enabled: false })]) {
      const { router, breaker } = setup({ binding: b, models: [model('primary')] });
      const failure = (await router.call('diagnostic', CALL)).error;
      expect(failure.kind).toBe('disabled');
      expect(breaker.successes).toEqual([]);
    }
  });

  it('applies the binding parameters to the request', async () => {
    const seen: unknown[] = [];
    const spy: LlmProvider = {
      kind: 'fake',
      complete: async (request, ref) => {
        seen.push(request);
        return new FakeLlmProvider().complete(request, ref);
      },
      stream: () => {
        throw new Error('unused');
      },
    };
    const { router } = setup({ binding: binding({ temperature: 0.3 }), models: [model('primary')], providers: [spy] });
    await router.call('diagnostic', CALL);
    expect(seen[0]).toMatchObject({ maxOutputTokens: 512, timeoutMs: 5_000, temperature: 0.3 });
  });

  it("builds the request from the binding's prompt version when given a builder", async () => {
    const versions: string[] = [];
    const { router } = setup({ binding: binding({ promptVersion: 'diagnostic@7' }), models: [model('primary')] });
    const routed = await router.call('diagnostic', (promptVersion) => {
      versions.push(promptVersion);
      return CALL;
    });
    expect(routed.isOk).toBe(true);
    expect(versions).toEqual(['diagnostic@7']);
  });

  it('does not build the request for a switched-off capability', async () => {
    const build = jest.fn(() => CALL);
    const { router } = setup({ binding: binding({ enabled: false }), models: [model('primary')] });
    await router.call('diagnostic', build);
    expect(build).not.toHaveBeenCalled();
  });

  describe('with a listener (plan 83, step 9)', () => {
    const listener = () => {
      const heard: string[] = [];
      return { heard, text: (delta: string) => heard.push(delta), restart: () => heard.push('<restart>') };
    };

    /** Speaks a few pieces, then fails retryably — what a dropped stream looks like. */
    class BreaksMidStream implements LlmProvider {
      readonly kind = 'openai' as const;
      constructor(private readonly said: string[] = []) {}
      complete(): never {
        throw new Error('not asked');
      }
      async *stream(): AsyncIterable<LlmChunk> {
        for (const text of this.said) yield { type: 'text_delta', text };
        throw new LlmError('overloaded', 'mid-stream');
      }
    }
    const SpeaksThenBreaks = class extends BreaksMidStream {
      constructor() {
        super(['{"ec']);
      }
    };

    it('streams the answer to the listener and returns the same checked result as a plain call', async () => {
      const { router } = setup({ binding: binding(), models: [model('primary'), model('fallback')] });
      const ear = listener();
      const routed = await router.call('diagnostic', CALL, undefined, ear);
      const plain = await router.call('diagnostic', CALL);
      expect(routed.value.result.output).toEqual(plain.value.result.output);
      expect(JSON.parse(ear.heard.join(''))).toEqual((routed.value.result.output as { data: unknown }).data);
    });

    it('restarts the listener when the fallback takes over from a model that had spoken', async () => {
      const { router } = setup({
        binding: binding(),
        models: [model('primary', { kind: 'openai' }), model('fallback')],
        providers: [new SpeaksThenBreaks(), new FakeLlmProvider()],
        keySet: true,
      });
      const ear = listener();
      const routed = await router.call('diagnostic', CALL, undefined, ear);
      expect(routed.value.role).toBe('fallback');
      expect(ear.heard[0]).toBe('{"ec');
      expect(ear.heard[1]).toBe('<restart>');
      expect(JSON.parse(ear.heard.slice(2).join(''))).toEqual({ echo: expect.any(String) });
    });

    it('does not restart for a fallback when the failed model said nothing', async () => {
      const { router } = setup({
        binding: binding(),
        models: [model('primary', { kind: 'openai' }), model('fallback')],
        providers: [new BreaksMidStream(), new FakeLlmProvider()],
        keySet: true,
      });
      const ear = listener();
      await router.call('diagnostic', CALL, undefined, ear);
      expect(ear.heard).not.toContain('<restart>');
    });
  });

  describe('payer regions', () => {
    const EU_ONLY = { allowedRegions: ['eu' as const] };

    it('steps over a primary outside the payer’s regions to a fallback inside them', async () => {
      const { router } = setup({
        binding: binding(),
        models: [model('primary', { region: 'us' }), model('fallback', { region: 'eu' })],
      });
      const routed = await router.call('diagnostic', CALL, EU_ONLY);
      expect(routed.value.role).toBe('fallback');
      expect(routed.value.attempts.map((a) => [a.role, a.outcome, a.reason])).toEqual([
        ['primary', 'skipped', 'region_not_allowed'],
        ['fallback', 'ok', null],
      ]);
    });

    it('refuses by policy when every model is outside the payer’s regions', async () => {
      const { router } = setup({
        binding: binding(),
        models: [model('primary', { region: 'us' }), model('fallback', { region: 'global' })],
      });
      const routed = await router.call('diagnostic', CALL, EU_ONLY);
      expect(routed.error).toMatchObject({ kind: 'refused', code: 'region_not_allowed' });
    });

    it('reports an outage, not a refusal, when the allowed model is down for another reason', async () => {
      const { router } = setup({
        binding: binding(),
        models: [model('primary', { region: 'us' }), model('fallback', { region: 'eu', enabled: false })],
      });
      expect((await router.call('diagnostic', CALL, EU_ONLY)).error.kind).toBe('unavailable');
    });

    it('matches regions literally: a local model is not allowed by an EU-only list', async () => {
      const { router } = setup({ binding: binding({ fallbackModelId: null }), models: [model('primary', { region: 'local' })] });
      expect((await router.call('diagnostic', CALL, EU_ONLY)).error.kind).toBe('refused');
      expect((await router.call('diagnostic', CALL, { allowedRegions: ['eu', 'local'] })).isOk).toBe(true);
    });
  });

  describe('speech (plan 82, step 8)', () => {
    const recognizer = (id: string, languages: string[], providerModelId = 'fake-speech', maxAudioSeconds = 60): ModelForCall => {
      const base = model(id, { providerModelId });
      return { ...base, model: { ...base.model, modality: 'speech', features: { languages, wordTimings: true, pronunciation: false, maxAudioSeconds } } };
    };
    const HEAR: SpeechGatewayRequest = {
      audio: { format: 'wav', data: silentWav(3_000) },
      referenceText: 'Jeg bor i Oslo og jobber på et kontor i sentrum',
      language: 'nb',
      pronunciation: false,
    };

    it('hears a recording through the speech adapter, with the binding’s timeout', async () => {
      const { router, breaker } = setup({ binding: binding({ capability: 'voice_review' }), models: [recognizer('primary', ['nb'])] });
      const routed = await router.callSpeech('voice_review', HEAR);
      expect(routed.isOk).toBe(true);
      expect(routed.value.result.transcript.length).toBeGreaterThan(0);
      expect(routed.value.result.audioMs).toBe(3_000);
      expect(breaker.successes).toEqual(['primary']);
    });

    it('steps over a recognizer without the recording’s language, and a language model, to the fallback', async () => {
      const { router } = setup({
        binding: binding({ capability: 'voice_review' }),
        models: [recognizer('primary', ['en']), recognizer('fallback', ['nb', 'nn'])],
      });
      const routed = await router.callSpeech('voice_review', HEAR);
      expect(routed.value.role).toBe('fallback');
      expect(routed.value.attempts[0]).toEqual({ role: 'primary', modelId: 'primary', outcome: 'skipped', reason: 'language_not_supported' , latencyMs: null, errorMessage: null });

      const stale = setup({ binding: binding({ capability: 'voice_review' }), models: [model('primary'), recognizer('fallback', ['nb'])] });
      const routedStale = await stale.router.callSpeech('voice_review', HEAR);
      expect(routedStale.value.attempts[0]?.reason).toBe('wrong_modality');
    });

    it('steps over a model that takes less audio than the recording is long to the fallback', async () => {
      const { router } = setup({
        binding: binding({ capability: 'voice_review' }),
        models: [recognizer('primary', ['nb'], 'fake-speech', 2), recognizer('fallback', ['nb'], 'fake-speech', 120)],
      });
      const routed = await router.callSpeech('voice_review', HEAR);
      expect(routed.value.role).toBe('fallback');
      expect(routed.value.attempts[0]).toEqual({ role: 'primary', modelId: 'primary', outcome: 'skipped', reason: 'audio_too_long' , latencyMs: null, errorMessage: null });

      const exact = setup({ binding: binding({ capability: 'voice_review' }), models: [recognizer('primary', ['nb'], 'fake-speech', 3)] });
      expect((await exact.router.callSpeech('voice_review', HEAR)).value.role).toBe('primary');
    });

    it('falls back on a retryable speech error and counts it against the primary', async () => {
      const { router, breaker } = setup({
        binding: binding({ capability: 'voice_review' }),
        models: [recognizer('primary', ['nb'], 'fake-speech-overloaded'), recognizer('fallback', ['nb'])],
      });
      const routed = await router.callSpeech('voice_review', HEAR);
      expect(routed.value.role).toBe('fallback');
      expect(routed.value.attempts.map((a) => [a.role, a.outcome, a.reason])).toEqual([
        ['primary', 'error', 'overloaded'],
        ['fallback', 'ok', null],
      ]);
      expect(breaker.failures.map((f) => f.key)).toEqual(['primary']);
    });

    describe('a plain recognizer that heard no word in a voice (plan 91, 1.8-79)', () => {
      const VOICE: SpeechGatewayRequest = {
        ...HEAR,
        audio: { format: 'wav', data: levelledWav([{ ms: 500, dbfs: -62 }, { ms: 2_500, dbfs: -22 }]) },
      };
      const assessor = (id: string, providerModelId: string): ModelForCall => {
        const base = model(id, { providerModelId });
        const features = { languages: ['nb'], wordTimings: true, pronunciation: true, maxAudioSeconds: 60 };
        return { ...base, model: { ...base.model, modality: 'speech', features } };
      };

      it('is refused as an answer, billed, and the fallback hears it — the primary stays healthy', async () => {
        const { router, breaker } = setup({
          binding: binding({ capability: 'voice_review' }),
          models: [recognizer('primary', ['nb'], 'fake-speech-silence'), recognizer('fallback', ['nb'])],
        });
        const routed = await router.callSpeech('voice_review', VOICE);
        expect(routed.value.role).toBe('fallback');
        expect(routed.value.result.words.length).toBeGreaterThan(0);
        expect(routed.value.attempts.map((a) => [a.role, a.outcome, a.reason])).toEqual([
          ['primary', 'error', 'invalid_response'],
          ['fallback', 'ok', null],
        ]);
        expect(routed.value.attempts[0]).toHaveProperty('costMicros');
        expect(breaker.failures).toEqual([]);
      });

      it('fails the call without a fallback, instead of answering "nothing read"', async () => {
        const { router } = setup({
          binding: binding({ capability: 'voice_review', fallbackModelId: null }),
          models: [recognizer('primary', ['nb'], 'fake-speech-silence')],
        });
        const routed = await router.callSpeech('voice_review', VOICE);
        expect(routed.isFail).toBe(true);
        expect(routed.error).toMatchObject({ kind: 'error', error: { code: 'invalid_response' } });
        expect(routed.error.kind === 'error' && routed.error.raw?.words).toEqual([]);
      });

      it('answers nothing heard in silence, and leaves a pronunciation assessor’s empty answer as it is', async () => {
        const silent = setup({
          binding: binding({ capability: 'voice_review', fallbackModelId: null }),
          models: [recognizer('primary', ['nb'], 'fake-speech-silence')],
        });
        expect((await silent.router.callSpeech('voice_review', HEAR)).value.result.words).toEqual([]);

        const azure = setup({
          binding: binding({ capability: 'voice_review_pronunciation', fallbackModelId: null }),
          models: [assessor('primary', 'fake-speech-silence')],
        });
        const assessed = await azure.router.callSpeech('voice_review_pronunciation', { ...VOICE, pronunciation: true });
        expect(assessed.value.result.words).toEqual([]);
        // Asked for plain recognition, the same model is judged as any recognizer.
        expect((await azure.router.callSpeech('voice_review_pronunciation', VOICE)).isFail).toBe(true);
      });
    });

    it('is refused as disabled without a binding', async () => {
      const { router } = setup({ binding: null, models: [] });
      expect((await router.callSpeech('voice_review', HEAR)).error.kind).toBe('disabled');
    });
  });

  describe('synthesis (plan 88, step 6b)', () => {
    const synthesizer = (id: string, voices: Record<string, string[]>, maxCharacters = 400): ModelForCall => {
      const base = model(id, { providerModelId: 'fake-tts' });
      return { ...base, model: { ...base.model, modality: 'tts', features: { languages: Object.keys(voices), voices, maxCharacters } } };
    };
    const SAY: SynthesisGatewayRequest = { text: 'Nå sier jeg bønder igjen.', language: 'nb', voice: null };

    it('speaks a text through the synthesis adapter, with the default voice', async () => {
      const { router, breaker } = setup({
        binding: binding({ capability: 'reference_synthesis' }),
        models: [synthesizer('primary', { nb: ['nb-NO-PernilleNeural', 'nb-NO-FinnNeural'] })],
      });
      const routed = await router.callSynthesis('reference_synthesis', SAY);
      expect(routed.isOk).toBe(true);
      expect(routed.value.result).toMatchObject({ voice: 'nb-NO-PernilleNeural', characters: 25, audio: { format: 'wav' } });
      expect(breaker.successes).toEqual(['primary']);
    });

    it('steps over a synthesizer without the voice asked for, or too short for the text, to the fallback', async () => {
      const voiced = setup({
        binding: binding({ capability: 'reference_synthesis' }),
        models: [synthesizer('primary', { nb: ['nb-NO-PernilleNeural'] }), synthesizer('fallback', { nb: ['nb-NO-FinnNeural'] })],
      });
      const routed = await voiced.router.callSynthesis('reference_synthesis', { ...SAY, voice: 'nb-NO-FinnNeural' });
      expect(routed.value.role).toBe('fallback');
      expect(routed.value.result.voice).toBe('nb-NO-FinnNeural');
      expect(routed.value.attempts[0]?.reason).toBe('voice_not_supported');

      const short = setup({
        binding: binding({ capability: 'reference_synthesis' }),
        models: [synthesizer('primary', { nb: ['v'] }, 10), synthesizer('fallback', { nb: ['v'] })],
      });
      expect((await short.router.callSynthesis('reference_synthesis', SAY)).value.attempts[0]?.reason).toBe('text_too_long');
    });

    it('steps over a recognizer and a model without the language', async () => {
      const base = model('primary');
      const recognizer: ModelForCall = {
        ...base,
        model: { ...base.model, modality: 'speech', features: { languages: ['nb'], wordTimings: true, pronunciation: false, maxAudioSeconds: 60 } },
      };
      const { router } = setup({
        binding: binding({ capability: 'reference_synthesis' }),
        models: [recognizer, synthesizer('fallback', { en: ['en-US-AvaNeural'] })],
      });
      const routed = await router.callSynthesis('reference_synthesis', SAY);
      expect(routed.error.kind).toBe('unavailable');
      expect(routed.error.attempts.map((a) => a.reason)).toEqual(['wrong_modality', 'language_not_supported']);
    });

    it("lists the voices of the language, the primary's first and each once (step 6b.2)", async () => {
      const { router } = setup({
        binding: binding({ capability: 'reference_synthesis' }),
        models: [
          synthesizer('primary', { nb: ['nb-NO-PernilleNeural', 'nb-NO-FinnNeural'], en: ['en-US-AvaNeural'] }),
          synthesizer('fallback', { nb: ['nb-NO-FinnNeural', 'nb-NO-IselinNeural'] }),
        ],
      });
      expect(await router.voicesOf('reference_synthesis', 'nb')).toEqual([
        'nb-NO-PernilleNeural',
        'nb-NO-FinnNeural',
        'nb-NO-IselinNeural',
      ]);
      expect(await router.voicesOf('reference_synthesis', 'de')).toEqual([]);
      expect(await setup({ binding: null, models: [] }).router.voicesOf('reference_synthesis', 'nb')).toEqual([]);
    });
  });
});

// Plan 96, step 2 (П-14, П-20): each called model leaves its time and failure on the route, and
// an answer that came back — kept or refused — its tokens and its price.
describe('ModelRouter attempt log (plan 96, step 2)', () => {
  const price = {
    effectiveFrom: new Date('2026-01-01T00:00:00Z'),
    inputPerMtok: '1',
    outputPerMtok: '10',
    cacheReadPerMtok: '0',
    cacheWritePerMtok: '0',
    audioPerHour: '0',
    charsPerMillion: '0',
    currency: 'USD',
  };
  const priced = (m: ModelForCall): ModelForCall => ({ ...m, currentPrice: price });
  const cut: LlmProvider = {
    kind: 'google',
    complete: async () => ({
      output: { kind: 'text', text: '{"ech' },
      stop: 'length',
      usage: { input: 900, output: 512, cacheRead: 0, cacheWrite: 0 },
      providerRequestId: 'cut',
      latencyMs: 15_000,
    }),
    stream: () => {
      throw new Error('unused');
    },
  };
  const failing = (error: LlmError): LlmProvider => ({
    kind: 'google',
    complete: async () => {
      throw error;
    },
    stream: () => {
      throw new Error('unused');
    },
  });

  it('times a failed primary and keeps its message, with no tokens when nothing came back', async () => {
    const { router } = setup({
      binding: binding(),
      models: [model('primary', { providerModelId: 'fake-rate-limited' }), priced(model('fallback'))],
    });
    const [primary, fallback] = (await router.call('diagnostic', CALL)).value.attempts;
    expect(primary).toMatchObject({ outcome: 'error', reason: 'rate_limited', errorMessage: 'fake: rate limited' });
    expect(primary!.latencyMs).toEqual(expect.any(Number));
    expect(primary).not.toHaveProperty('usage');
    expect(primary).not.toHaveProperty('costMicros');
    expect(fallback).toMatchObject({ outcome: 'ok', errorMessage: null, currency: 'USD' });
    expect(fallback!.usage!.input).toBeGreaterThan(0);
    expect(fallback!.costMicros).toEqual(expect.any(Number));
  });

  it("keeps a cut primary's tokens and price on its attempt while the fallback answers", async () => {
    const { router } = setup({
      binding: binding(),
      models: [priced(model('primary', { kind: 'google' })), model('fallback')],
      providers: [cut, new FakeLlmProvider()],
    });
    const routed = await router.call('diagnostic', CALL);
    expect(routed.value.role).toBe('fallback');
    expect(routed.value.attempts[0]).toMatchObject({
      outcome: 'error',
      reason: 'invalid_response',
      errorMessage: 'Answer is truncated at the output limit',
      usage: { input: 900, output: 512, cacheRead: 0, cacheWrite: 0 },
      // 900 × 1 + 512 × 10 micro-USD
      costMicros: 6020,
      currency: 'USD',
    });
    // The fallback has no price: its answer is metered, its cost unknown.
    expect(routed.value.attempts[1]).toMatchObject({ outcome: 'ok', costMicros: null, currency: null });
  });

  it('keeps the tokens of a cut answer even when every model failed', async () => {
    const { router } = setup({
      binding: binding(),
      models: [priced(model('primary', { kind: 'google' })), model('fallback', { providerModelId: 'fake-timeout' })],
      providers: [cut, new FakeLlmProvider()],
    });
    const failure = (await router.call('diagnostic', CALL)).error;
    if (failure.kind !== 'error') throw new Error(failure.kind);
    expect(failure.attempts.map((a) => [a.reason, a.costMicros ?? 'absent'])).toEqual([
      ['invalid_response', 6020],
      ['timeout', 'absent'],
    ]);
  });

  it("cuts a long provider message to 200 characters", async () => {
    const { router } = setup({
      binding: binding({ fallbackModelId: null }),
      models: [model('primary', { kind: 'google' })],
      providers: [failing(new LlmError('overloaded', `Google: ${'x'.repeat(500)}`))],
    });
    const [attempt] = (await router.call('diagnostic', CALL)).error.attempts;
    expect(attempt!.errorMessage).toHaveLength(200);
    expect(attempt!.errorMessage!.endsWith('…')).toBe(true);
  });
});
