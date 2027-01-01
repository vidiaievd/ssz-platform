import type { AiGateway, GatewaySpeechCall } from '../../../gateway/application/ai-gateway.js';
import type { SpeechGatewayRequest } from '../../../gateway/application/model-router.js';
import type { CallContext } from '../../../ledger/domain/ai-call.js';
import { levelledWav } from '../../../providers/domain/wav.fixture.js';
import { wavDurationMs } from '../../../providers/domain/wav.js';
import { Result } from '../../../../shared/kernel/result.js';
import { LiveSpeechHearing } from './live-speech-hearing.js';

// Plan 104, К2.

const FIRST = 'speech_review_hearing';
const SECOND = 'speech_review_second_hearing';
const CONTEXT: CallContext = {
  payer: { type: 'user', id: 'c8655ecd-0000-4000-8000-000000000001' },
  actor: { userId: 'c8655ecd-0000-4000-8000-000000000001', role: null },
  surface: 'self_study_advisory',
};
/** Two seconds of voice with three seconds of room before it and two after. */
const TAKE = levelledWav([{ ms: 3_000, dbfs: -65 }, { ms: 2_000, dbfs: -20 }, { ms: 2_000, dbfs: -65 }]);

let counter = 0;
const call = (routed: unknown): GatewaySpeechCall =>
  ({ routed, recorded: { callId: `call-${++counter}`, cost: null, credits: '0' }, latencyMs: 1 }) as unknown as GatewaySpeechCall;
/** The voice starts at 3 s of the take; what was cut before it is 2 850 ms. */
const LEAD_MS = 2_850;
const wordsOf = (text: string, fromMs: number) =>
  text.split(' ').filter(Boolean).map((t, i) => ({ text: t, startMs: fromMs + i * 500, endMs: fromMs + i * 500 + 400, confidence: null }));
const heard = (text: string, model: string) =>
  call(Result.ok({ result: { words: wordsOf(text, model === 'whisper' ? LEAD_MS + 100 : 100), pronunciation: null }, model: { model: { id: model } }, attempts: [] }));
const failed = (code: string, raw: unknown = null, model = 'whisper') =>
  call(Result.fail({ kind: 'error', error: { code }, raw, model: { model: { id: model } }, attempts: [] }));
const notRouted = (failure: Record<string, unknown>) => call(Result.fail({ attempts: [], ...failure }));

function setup(answers: Record<string, GatewaySpeechCall[]>, admission: Record<string, unknown> = {}) {
  const asked: Array<{ agent: string; request: SpeechGatewayRequest }> = [];
  const gateway = {
    admits: async (agent: string) => (admission[agent] ? Result.fail(admission[agent]) : Result.ok(undefined)),
    callSpeech: async (agent: string, _context: CallContext, request: SpeechGatewayRequest) => {
      asked.push({ agent, request });
      const next = answers[agent]?.shift();
      if (!next) throw new Error(`${agent} asked once too often`);
      return next;
    },
  } as unknown as AiGateway;
  return { hearing: new LiveSpeechHearing(gateway, [0, 0]), asked };
}

describe('LiveSpeechHearing', () => {
  it('has both recognizers hear the take, told nothing, and compares them', async () => {
    const { hearing, asked } = setup({ [FIRST]: [heard('jeg har jobbe her', 'whisper')], [SECOND]: [heard('jeg har jobbet her', 'azure')] });
    const result = await hearing.hear(CONTEXT, 'nb', TAKE);
    expect(result).toMatchObject({ kind: 'made_out', marked: 'jeg har {jobbe | jobbet} her', share: 0.75 });
    expect(result.aiCallIds).toHaveLength(2);
    expect(asked.map((a) => a.agent).sort()).toEqual([FIRST, SECOND]);
    for (const { request } of asked) {
      expect(request).toMatchObject({ referenceText: null, pronunciation: false, language: 'nb' });
    }
    // Whisper hears the whole take; Azure is not paid for the silence: the voice, 150 ms before, 250 ms after.
    const lengthOf = (agent: string) => wavDurationMs(asked.find((a) => a.agent === agent)!.request.audio.data);
    expect(lengthOf(FIRST)).toBe(7_000);
    expect(lengthOf(SECOND)).toBe(2_400);
  });

  it('asks nobody about a take without a voice, or with a click only', async () => {
    const { hearing, asked } = setup({});
    expect(await hearing.hear(CONTEXT, 'nb', levelledWav([{ ms: 3_000, dbfs: -60 }]))).toMatchObject({ kind: 'unclear', reason: 'inaudible', aiCallIds: [] });
    const click = levelledWav([{ ms: 1_000, dbfs: -65 }, { ms: 120, dbfs: -15 }, { ms: 500, dbfs: -65 }]);
    expect(await hearing.hear(CONTEXT, 'nb', click)).toMatchObject({ kind: 'unclear', reason: 'no_speech' });
    expect(asked).toEqual([]);
  });

  it('calls a take unclear when too few words were heard alike, keeping what was heard', async () => {
    const { hearing } = setup({ [FIRST]: [heard('derfor har jeg ikke', 'whisper')], [SECOND]: [heard('takk for at ikke', 'azure')] });
    const result = await hearing.hear(CONTEXT, 'nb', TAKE);
    expect(result).toMatchObject({ kind: 'unclear', reason: 'too_little_agreed', share: 0.25 });
    expect(result.kind === 'unclear' && result.words).toHaveLength(4);
  });

  it('reads "no word in a voice" as a hearing of nothing, not as a failure', async () => {
    const { hearing } = setup({ [FIRST]: [failed('invalid_response', { words: [] })], [SECOND]: [heard('jeg bor her', 'azure')] });
    expect(await hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'unclear', reason: 'too_little_agreed', share: 0 });
  });

  it('waits for a busy recognizer, asking the other once', async () => {
    const { hearing, asked } = setup({
      [FIRST]: [failed('overloaded'), notRouted({ kind: 'unavailable', attempts: [{ reason: 'breaker_open' }] }), heard('jeg bor her', 'whisper')],
      [SECOND]: [heard('jeg bor her', 'azure')],
    });
    expect(await hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'made_out', share: 1 });
    expect(asked.filter((a) => a.agent === FIRST)).toHaveLength(3);
    expect(asked.filter((a) => a.agent === SECOND)).toHaveLength(1);
  });

  it('gives up on a recognizer that stays busy, and at once on one that failed for good', async () => {
    const busy = setup({ [FIRST]: [failed('overloaded'), failed('overloaded'), failed('overloaded')], [SECOND]: [heard('ja', 'azure')] });
    expect(await busy.hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'failed', errorCode: 'overloaded' });
    for (const code of ['timeout', 'auth']) {
      const broken = setup({ [FIRST]: [heard('ja', 'whisper')], [SECOND]: [failed(code)] });
      expect(await broken.hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'failed', errorCode: code });
    }
    const unbound = setup({ [FIRST]: [notRouted({ kind: 'unavailable', attempts: [{ reason: 'provider_disabled' }] })], [SECOND]: [heard('ja', 'azure')] });
    expect(await unbound.hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'failed', errorCode: 'unavailable' });
  });

  it('pays for no hearing when either may not be asked, and says when the allowance renews', async () => {
    const periodEnd = new Date('2027-01-01T00:00:00Z');
    const spent = setup({}, { [SECOND]: { kind: 'refused', code: 'quota_exhausted', periodEnd } });
    expect(await spent.hearing.hear(CONTEXT, 'nb', TAKE)).toEqual({ kind: 'refused', cause: 'quota_exhausted', periodEnd, aiCallIds: [] });
    const off = setup({}, { [FIRST]: { kind: 'disabled', binding: null } });
    expect(await off.hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'refused', cause: 'disabled', periodEnd: null });
    const unread = setup({}, { [FIRST]: { kind: 'gate_unavailable' } });
    expect(await unread.hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'failed', errorCode: 'gate_unavailable' });
    expect([...spent.asked, ...off.asked, ...unread.asked]).toEqual([]);
  });

  it('carries a refusal that came between the check and the call', async () => {
    const periodEnd = new Date('2027-01-01T00:00:00Z');
    const { hearing } = setup({ [FIRST]: [heard('ja', 'whisper')], [SECOND]: [notRouted({ kind: 'refused', code: 'quota_exhausted', periodEnd })] });
    expect(await hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'refused', cause: 'quota_exhausted', periodEnd });
  });

  it('refuses two hearings by one model: it would agree with itself', async () => {
    const { hearing } = setup({ [FIRST]: [heard('jeg bor her', 'azure')], [SECOND]: [heard('jeg bor her', 'azure')] });
    expect(await hearing.hear(CONTEXT, 'nb', TAKE)).toMatchObject({ kind: 'failed', errorCode: 'same_recognizer' });
  });
});
