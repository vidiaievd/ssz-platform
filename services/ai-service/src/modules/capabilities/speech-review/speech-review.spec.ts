import type { CommandBus } from '@nestjs/cqrs';
import type { ConfigService } from '@nestjs/config';
import type { ConsumeMessage } from 'amqplib';
import type { AppConfig } from '../../../config/configuration.js';
import { Result } from '../../../shared/kernel/result.js';
import { featureKeyOf } from '../../access/domain/entitlement.js';
import type { AiGateway, GatewayCall } from '../../gateway/application/ai-gateway.js';
import type { GatewayInput, GatewayRequest } from '../../gateway/application/model-router.js';
import type { CallContext } from '../../ledger/domain/ai-call.js';
import { SchemaGuard } from '../../providers/application/schema-guard.js';
import type { LlmRequest } from '../../providers/domain/llm-request.js';
import type { LlmResult } from '../../providers/domain/llm-result.js';
import { toGeminiSchema } from '../../providers/infrastructure/google/gemini-schema.js';
import type { ExplanationLanguage } from '../application/explanation-language.js';
import { findCapability } from '../catalog.js';
import type { AtomCatalogResolver } from '../grammar-atoms/application/atom-catalog.resolver.js';
import { EMPTY_CATALOG, type AtomCatalog } from '../grammar-atoms/domain/atom-catalog.js';
import { AdvisoryWriter } from '../review-advisory/application/advisory-writer.js';
import type { AdvisoryToWrite, IAdvisoryAttemptsClient } from '../review-advisory/application/ports/advisory-attempts.client.js';
import { HttpAdvisoryAttemptsClient } from '../review-advisory/infrastructure/http-advisory-attempts.client.js';
import { LearnerPayerResolver } from '../review-direct/application/learner-payer.resolver.js';
import type { DraftWriteMeta } from '../review-draft/application/ports/review-attempts.client.js';
import type { RecordingAudio } from '../voice-review/application/ports/recording-audio.source.js';
import type { LiveHearing, LiveSpeechHearing } from './application/live-speech-hearing.js';
import { SpeechReviewCommand } from './application/speech-review/speech-review.command.js';
import { SpeechReviewHandler } from './application/speech-review/speech-review.handler.js';
import { compareHearings } from './domain/compare-hearings.js';
import { toSpeechReviewInput, unheardReview, type HeardPrompt } from './domain/speech-review.js';
import type { SpeechSubject, SpeechSubjectPrompt, SpeechSubjectResult } from './domain/speech-subject.js';
import { speechReviewRequest } from './prompts/prompts.js';
import { SpeechReviewConsumer } from './presentation/speech-review.consumer.js';
import { SPEECH_REVIEW } from './speech-review.capability.js';

// Plan 104, К3.

jest.mock('amqp-connection-manager', () => ({ __esModule: true, default: { connect: jest.fn() } }));

const ATTEMPT = 'a0000000-0000-4000-8000-000000000104';
const LEARNER = 'c8655ecd-0000-4000-8000-000000000001';
const SCHOOL = 'f3ced490-5f8b-4d04-bd05-45ab1a101ff8';
const COURSE = 'c0000000-0000-4000-8000-000000000001';
const ATOM = 'nb:order.v2';
const CATALOG: AtomCatalog = [{ atomId: ATOM, status: 'in_queue', ruleTitle: 'Word order', title: 'Verb second', description: null }];

const prompt = (n: number, over: Partial<SpeechSubjectPrompt> = {}): SpeechSubjectPrompt => ({
  itemId: `p${n}`,
  label: `Line ${n}`,
  situation: `Situation ${n}`,
  partner: `Partner ${n}?`,
  plan: [],
  imageCaption: '',
  example: `Example ${n}`,
  teacherNote: '',
  assetId: `asset-${n}`,
  seconds: 10,
  ...over,
});
const criterion = (id: string) => ({ id, name: id, desc: '', weight: 1 as const, levels: ['a', 'b', 'c', 'd'] as [string, string, string, string] });
const task = (itemKey: string | null, taskKey: string) => ({ itemKey, taskKey, yes: `yes ${taskKey}`, partly: `partly ${taskKey}` });

const subject = (over: Partial<SpeechSubject> = {}): SpeechSubject => ({
  template: 'read_aloud',
  mode: 'dialogue',
  targetLanguage: 'nb',
  instruction: 'Svar kunden.',
  ai: { on: true },
  prompts: [prompt(1), prompt(2)],
  criteria: [criterion('content'), criterion('lang')],
  tasks: [task('p1', 'be.raad'), task('p2', 'forstaa.bekrefte')],
  carriedItemIds: [],
  ...over,
});
const result = (over: Partial<SpeechSubjectResult> = {}): SpeechSubjectResult => ({
  attemptId: ATTEMPT,
  userId: LEARNER,
  schoolId: null,
  courseId: COURSE,
  templateCode: 'read_aloud',
  skip: null,
  subject: subject(),
  ...over,
});

const timed = (text: string) => text.split(' ').map((t, i) => ({ text: t, startMs: i * 500, endMs: i * 500 + 400, confidence: null }));
const madeOut = (first: string, second = first): LiveHearing => ({ kind: 'made_out', aiCallIds: ['h1', 'h2'], ...compareHearings(timed(first), timed(second)) });
const unclear: LiveHearing = { kind: 'unclear', reason: 'too_little_agreed', words: [{ text: 'takk', agreed: false, other: null }], share: 0.1, aiCallIds: [] };

const mark = (level: number, reason = ' Fordi. ') => ({ mark: level, reason });
const marksOf = (n: number) => ({ criterion_1: mark(n), criterion_2: mark(n) });
const REVIEW = {
  items: [
    { answer: 1, aspect: 'order', fragment: 'i går jeg prøvde', comment: ' Verbet på plass to. ', suggestion: 'i går prøvde jeg', atomId: ATOM },
    { answer: 2, aspect: 'grammar', fragment: 'jobbet', comment: 'Endelsen.', suggestion: 'jobber', atomId: null },
  ],
  marks: { answer_1: marksOf(2), answer_2: marksOf(3) },
  tasks: { task_1: { result: 'yes', reason: 'Du spurte. ' }, task_2: { result: 'partly', reason: 'Du svarte først.' } },
  outcome: 'approved',
  summary: ' Bra. Se på ordstillingen. ',
};

const MODEL = { model: { id: 'model-1', providerId: 'provider-1', providerModelId: 'fake-1' }, provider: { code: 'fake' } };
const BINDING = { promptVersion: 'speech_review@3' };
const recorded = { callId: 'call-1', cost: null, credits: '0' };
const answered = (data: unknown): GatewayCall =>
  ({
    routed: Result.ok({ result: { output: { kind: 'structured', data }, usage: null }, model: MODEL, role: 'primary', binding: BINDING, attempts: [] }),
    recorded,
    latencyMs: 5,
  }) as unknown as GatewayCall;
const failedWith = (code: string): GatewayCall =>
  ({
    routed: Result.fail({ kind: 'error', error: { code, message: code }, model: MODEL, role: 'primary', binding: BINDING, raw: null, attempts: [] }),
    recorded,
    latencyMs: 5,
  }) as unknown as GatewayCall;

interface Setup {
  found?: SpeechSubjectResult | null;
  hearings?: LiveHearing[];
  calls?: GatewayCall[];
  admission?: unknown;
  audio?: RecordingAudio[];
  catalog?: AtomCatalog;
  put?: Array<'ok' | { code: string }>;
}

function setup({ found = result(), hearings, calls = [answered(REVIEW)], admission, audio = [], catalog = CATALOG, put = [] }: Setup = {}) {
  const asked: Array<{ capability: string; context: CallContext; request: GatewayRequest }> = [];
  const gateway = {
    admits: async () => (admission ? Result.fail(admission) : Result.ok(undefined)),
    call: async (capability: string, context: CallContext, input: GatewayInput) => {
      asked.push({ capability, context, request: typeof input === 'function' ? input('speech_review@3') : input });
      const next = calls.shift();
      if (!next) throw new Error('asked once too often');
      return next;
    },
  } as unknown as AiGateway;
  const toHear = hearings ?? [madeOut('i går jeg prøvde en ny versjon'), madeOut('jeg jobbe her', 'jeg jobbet her')];
  const heard: Uint8Array[] = [];
  const hearing = {
    hear: async (_context: CallContext, _language: string, wav: Uint8Array) => {
      heard.push(wav);
      return toHear.shift()!;
    },
  } as unknown as LiveSpeechHearing;
  const writes: Array<{ advisory: AdvisoryToWrite; meta: DraftWriteMeta | null }> = [];
  const attempts: IAdvisoryAttemptsClient = {
    getSubject: async () => null,
    getSpeechSubject: async () => found,
    putAdvisory: async (_id, advisory, meta) => {
      writes.push({ advisory, meta });
      const next = put.shift() ?? 'ok';
      return next === 'ok' ? { written: true } : { written: false, code: next.code };
    },
  };
  const handler = new SpeechReviewHandler(
    gateway,
    new LearnerPayerResolver(),
    attempts,
    { fetch: async () => audio.shift() ?? { kind: 'ready', wav: new Uint8Array([1]) } },
    hearing,
    { of: async () => 'ru' } as unknown as ExplanationLanguage,
    { forLearner: async () => catalog } as unknown as AtomCatalogResolver,
    new AdvisoryWriter(attempts, 0),
    [0],
    [0, 0],
  );
  return { run: () => handler.execute(new SpeechReviewCommand(ATTEMPT)), asked, heard, writes };
}

describe('speech_review capability', () => {
  it('is bound by its own code and sold with the review of written work', () => {
    expect(findCapability('speech_review')).toBe(SPEECH_REVIEW);
    expect(featureKeyOf('speech_review')).toBe('ai.review_advisory');
    expect(SPEECH_REVIEW.promptVersions).toEqual(['speech_review@1', 'speech_review@2', 'speech_review@3']);
  });
});

describe('SpeechReviewHandler', () => {
  it('has every take heard, asks once about all of them, and writes only the remarks that hold', async () => {
    const { run, asked, heard, writes } = setup();
    expect(await run()).toEqual({ kind: 'settled', status: 'ready', cause: null, remarks: 1, aiCallId: 'call-1' });
    expect(heard).toHaveLength(2);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({
      capability: 'speech_review',
      context: { payer: { type: 'user', id: LEARNER }, actor: { userId: LEARNER, role: null }, surface: 'self_study_advisory' },
    });
    expect(writes).toEqual([
      {
        advisory: {
          status: 'ready',
          // The second remark stands on a word the recognizers heard differently.
          items: [
            {
              itemId: 'p1',
              sentenceIndex: 1,
              aspect: 'order',
              fragment: 'i går jeg prøvde',
              comment: 'Verbet på plass to.',
              suggestion: 'i går prøvde jeg',
              atomRef: { atomType: 'grammar_rule_atom', atomId: ATOM },
            },
          ],
          summary: 'Bra. Se på ordstillingen.',
          marks: null,
          verdict: { outcome: 'approved', decisions: [] },
          speech: {
            prompts: [
              {
                itemId: 'p1',
                status: 'reviewed',
                words: timed('i går jeg prøvde en ny versjon').map(({ text }) => ({ text, agreed: true, other: null })),
                marks: [
                  { criterionId: 'content', mark: 2, reason: 'Fordi.' },
                  { criterionId: 'lang', mark: 2, reason: 'Fordi.' },
                ],
              },
              {
                itemId: 'p2',
                status: 'reviewed',
                words: [
                  { text: 'jeg', agreed: true, other: null },
                  { text: 'jobbet', agreed: false, other: 'jobbe' },
                  { text: 'her', agreed: true, other: null },
                ],
                marks: [
                  { criterionId: 'content', mark: 3, reason: 'Fordi.' },
                  { criterionId: 'lang', mark: 3, reason: 'Fordi.' },
                ],
              },
            ],
            speechMarks: [
              { itemKey: 'p1', taskKey: 'be.raad', result: 'yes', reason: 'Du spurte.' },
              { itemKey: 'p2', taskKey: 'forstaa.bekrefte', result: 'partly', reason: 'Du svarte først.' },
            ],
          },
        },
        meta: { aiCallId: 'call-1', providerId: 'provider-1', modelId: 'model-1', promptVersion: 'speech_review@3' },
      },
    ]);
  });

  it('leaves an answer nobody could make out as unclear and reviews the rest', async () => {
    const review = {
      ...REVIEW,
      items: [{ answer: 1, aspect: 'order', fragment: 'i går jeg', comment: 'Verbet.', suggestion: 'i går har jeg' }],
      marks: { answer_1: marksOf(3) },
      tasks: { task_1: REVIEW.tasks.task_2 },
    };
    const { run, asked, writes } = setup({ hearings: [unclear, madeOut('i går jeg prøvde')], calls: [answered(review)], catalog: EMPTY_CATALOG });
    expect(await run()).toMatchObject({ kind: 'settled', status: 'ready', remarks: 1 });
    const { advisory } = writes[0]!;
    if (advisory.status !== 'ready' || !('speech' in advisory)) throw new Error('not a speech review');
    expect(advisory.speech.prompts.map((p) => [p.itemId, p.status, p.marks.length])).toEqual([['p1', 'unclear', 0], ['p2', 'reviewed', 2]]);
    expect(advisory.speech.speechMarks.map((m) => m.itemKey)).toEqual(['p2']);
    // Numbered among all the prompts, not among those the model saw; no catalogue, no atom.
    expect(advisory.items).toEqual([{ itemId: 'p2', sentenceIndex: 2, aspect: 'order', fragment: 'i går jeg', comment: 'Verbet.', suggestion: 'i går har jeg' }]);
    const text = JSON.stringify(asked[0]!.request.messages);
    expect(text).toContain('Situation 2');
    expect(text).not.toContain('Situation 1');
    expect(asked[0]!.request.system).toContain('1 more of the learner');
  });

  it('asks no model when nothing was made out: neither a verdict nor a mark', async () => {
    const { run, asked, writes } = setup({ hearings: [unclear, unclear] });
    expect(await run()).toEqual({ kind: 'settled', status: 'ready', cause: null, remarks: 0, aiCallId: null });
    expect(asked).toHaveLength(0);
    expect(writes[0]).toMatchObject({ advisory: { status: 'ready', verdict: null, summary: null, items: [], speech: { speechMarks: [] } }, meta: null });
  });

  it.each<[string, Setup, AdvisoryToWrite]>([
    ['the agent switched off', { admission: { kind: 'disabled', binding: null } }, { status: 'refused', reason: 'disabled', availableAt: null }],
    [
      'the allowance spent',
      { admission: { kind: 'refused', code: 'quota_exhausted', periodEnd: new Date(0) } },
      { status: 'refused', reason: 'quota_exhausted', availableAt: new Date(0) },
    ],
    ['the tariff unreadable', { admission: { kind: 'gate_unavailable' } }, { status: 'failed', errorCode: 'gate_unavailable' }],
    ['the author’s AI stage off', { found: result({ subject: subject({ ai: { on: false } }) }) }, { status: 'failed', errorCode: 'ai_off' }],
    ['a passage read aloud', { found: result({ skip: 'TEMPLATE_NOT_SUPPORTED', subject: null }) }, { status: 'failed', errorCode: 'template_not_supported' }],
    ['a take media does not have', { audio: [{ kind: 'missing' }] }, { status: 'failed', errorCode: 'recording_missing' }],
    [
      'a take media never finished',
      { audio: Array.from({ length: 4 }, () => ({ kind: 'pending' as const })) },
      { status: 'failed', errorCode: 'recording_not_ready' },
    ],
  ])('hears nobody, settling the record — %s', async (_what, given, advisory) => {
    const { run, heard, asked, writes } = setup(given);
    await run();
    expect(writes).toEqual([{ advisory, meta: null }]);
    expect(heard).toHaveLength(0);
    expect(asked).toHaveLength(0);
  });

  it('stops at the first take that cannot be heard: part of the work is not the work', async () => {
    const failed = setup({ hearings: [{ kind: 'failed', errorCode: 'timeout', aiCallIds: [] }] });
    await failed.run();
    expect(failed.writes[0]!.advisory).toEqual({ status: 'failed', errorCode: 'timeout' });
    expect(failed.heard).toHaveLength(1);

    const periodEnd = new Date('2027-01-14T00:00:00Z');
    const refused = setup({ hearings: [madeOut('ja'), { kind: 'refused', cause: 'quota_exhausted', periodEnd, aiCallIds: [] }] });
    await refused.run();
    expect(refused.writes[0]!.advisory).toEqual({ status: 'refused', reason: 'quota_exhausted', availableAt: periodEnd });
    expect(refused.asked).toHaveLength(0);
  });

  it('waits for a busy model and asks once more for an answer it cannot use', async () => {
    const busy = setup({ calls: [failedWith('overloaded'), failedWith('invalid_response'), answered(REVIEW)] });
    expect(await busy.run()).toMatchObject({ kind: 'settled', status: 'ready' });

    const unusable = setup({ calls: [failedWith('invalid_response'), failedWith('invalid_response')] });
    expect(await unusable.run()).toMatchObject({ kind: 'settled', status: 'failed', cause: 'invalid_response' });

    const slow = setup({ calls: [failedWith('timeout')] });
    expect(await slow.run()).toMatchObject({ kind: 'settled', status: 'failed', cause: 'timeout' });
  });

  it('settles as failed a review the engine cannot read', async () => {
    const { run, writes } = setup({ put: [{ code: 'VERDICT_INCOMPLETE' }] });
    expect(await run()).toMatchObject({ kind: 'settled', status: 'failed', cause: 'engine_verdict_incomplete' });
    expect(writes).toHaveLength(2);
  });

  it.each<[string, SpeechSubjectResult | null, string]>([
    ['an unknown attempt', null, 'attempt_not_found'],
    ['a record settled already (a redelivery)', result({ skip: 'ADVISORY_EXISTS', subject: null }), 'advisory_exists'],
    ['a school’s work', result({ schoolId: SCHOOL }), 'school_work'],
  ])('skips %s', async (_what, found, reason) => {
    const { run, writes } = setup({ found });
    expect(await run()).toEqual({ kind: 'skipped', reason });
    expect(writes).toHaveLength(0);
  });
});

describe('speech_review prompts', () => {
  const heardOf = (...marked: Array<string | null>): HeardPrompt[] =>
    marked.map((m, i) => ({ prompt: prompt(i + 1), marked: m, words: m === null ? [] : m.split(' ').map((text) => ({ text, agreed: true, other: null })) }));
  const inputOf = (over: Partial<SpeechSubject> = {}, heard = heardOf('ja det gjør vi', 'takk')) =>
    toSpeechReviewInput(subject(over), heard, { target: 'Norwegian Bokmål', comment: 'Russian' });
  const requestOf = (over?: Partial<SpeechSubject>, heard?: HeardPrompt[], catalog = EMPTY_CATALOG) =>
    speechReviewRequest('speech_review@3', inputOf(over, heard), catalog);
  const check = (request: GatewayRequest, data: unknown) =>
    new SchemaGuard().check({ output: { kind: 'structured', data }, stop: 'end' } as unknown as LlmResult, request as LlmRequest).isOk;

  it('accepts a whole answer and refuses one with a mark, a task or a reason missing', () => {
    const request = requestOf({}, undefined, CATALOG);
    expect(check(request, REVIEW)).toBe(true);
    expect(check(request, { ...REVIEW, marks: { answer_1: marksOf(2) } })).toBe(false);
    expect(check(request, { ...REVIEW, tasks: { task_1: REVIEW.tasks.task_1 } })).toBe(false);
    expect(check(request, { ...REVIEW, tasks: { ...REVIEW.tasks, task_2: { result: 'no', reason: ' ' } } })).toBe(false);
    expect(check(request, { ...REVIEW, items: [{ ...REVIEW.items[0], answer: 3 }] })).toBe(false);
    expect(check(request, { ...REVIEW, items: [{ ...REVIEW.items[0], aspect: 'pronunciation' }] })).toBe(false);
  });

  it('asks for neither marks nor tasks where the work has none', () => {
    const request = requestOf({ criteria: [], tasks: [] });
    const { marks: _marks, tasks: _tasks, ...bare } = { ...REVIEW, items: [] };
    expect(check(request, bare)).toBe(true);
    expect(request.system).not.toContain('marks.answer_N');
    expect(request.system).not.toContain('halfDone');
  });

  it('reaches Gemini in its native mode', () => {
    expect(toGeminiSchema(requestOf({}, undefined, CATALOG).responseSchema!.schema)).toMatchObject({ ok: true });
  });

  it('marks the work as a whole only when all of it was heard', () => {
    const tasks = [task(null, 'fortelle.erfaringer'), task('p2', 'be.raad')];
    expect(inputOf({ tasks }).tasks).toHaveLength(2);
    expect(inputOf({ tasks }, heardOf(null, 'takk')).tasks.map((t) => t.itemKey)).toEqual(['p2']);
    expect(inputOf({ tasks, carriedItemIds: ['p3'] }).tasks.map((t) => t.itemKey)).toEqual(['p2']);
  });

  it('writes to the learner in their language and leaves empty fields out of the task', () => {
    const request = requestOf();
    expect(request.system).toContain('in Russian, at their level');
    const [part] = request.messages[0]!.parts;
    const work = JSON.parse((part as { text: string }).text) as { answers: Array<Record<string, unknown>>; tasks: unknown[] };
    expect(work.answers[0]).toEqual({
      answer: 1,
      title: 'Line 1',
      situation: 'Situation 1',
      lineAnswered: 'Partner 1?',
      example: 'Example 1',
      transcript: 'ja det gjør vi',
    });
    expect(work.tasks[1]).toEqual({ task: 2, answer: 2, done: 'yes forstaa.bekrefte', halfDone: 'partly forstaa.bekrefte' });
  });

  it('says in v2 of every text to the learner what language it is in and what it is never about', () => {
    const [v1, v2] = ['speech_review@1', 'speech_review@2'].map((v) => speechReviewRequest(v, inputOf(), EMPTY_CATALOG));
    const added = v2!.system!.slice(v1!.system!.length);
    expect(v2!.system!.startsWith(v1!.system!)).toBe(true);
    expect(added).toContain('Write each of them in Russian');
    expect(added).toContain('no word on pronunciation');
    expect(added).toContain('Never let the learner know of the recognizers');
    const notes = (request: GatewayRequest) => JSON.stringify(request.responseSchema!.schema).split('In Russian; nothing about pronunciation').length - 1;
    // A comment, two criteria of two answers, two tasks and the summary.
    expect(notes(v2!)).toBe(8);
    expect(notes(v1!)).toBe(0);
    expect(v2!.messages).toEqual(v1!.messages);
  });

  it('holds in v3 the reasons and the summary to the rules of the remarks', () => {
    const [v2, v3] = ['speech_review@2', 'speech_review@3'].map((v) => speechReviewRequest(v, inputOf(), EMPTY_CATALOG));
    expect(v3!.system!.startsWith(v2!.system!)).toBe(true);
    expect(v3!.system!.slice(v2!.system!.length)).toContain('only when it is one of your `items`');
    expect({ ...v3, system: null, responseSchema: null }).toEqual({ ...v2, system: null, responseSchema: null });
    expect(v3!.responseSchema!.schema).toEqual(v2!.responseSchema!.schema);
  });

  it('refuses a version it does not know', () => {
    expect(() => speechReviewRequest('speech_review@9', inputOf(), EMPTY_CATALOG)).toThrow('speech_review@9');
  });

  it('cuts a stretch one recognizer spelled out at length to what the engine takes', () => {
    const [heard] = heardOf('ja');
    const review = unheardReview([{ ...heard!, words: [{ text: 'ja', agreed: false, other: 'x'.repeat(500) }] }]);
    expect(review.speech.prompts[0]!.words[0]!.other).toHaveLength(200);
  });
});

describe('SpeechReviewConsumer', () => {
  it('takes live answers and leaves written work to the other queue', async () => {
    const executed: unknown[] = [];
    const bus = { execute: async (c: unknown) => (executed.push(c), { kind: 'skipped', reason: 'advisory_exists' }) } as unknown as CommandBus;
    const acks: string[] = [];
    const channel = { ack: () => acks.push('ack'), nack: () => acks.push('nack') };
    const target = new SpeechReviewConsumer({ get: () => undefined } as unknown as ConfigService<AppConfig>, bus);
    const message = (templateCode: string) =>
      ({
        content: Buffer.from(JSON.stringify({ payload: { attemptId: ATTEMPT, userId: LEARNER, templateCode } })),
        fields: { routingKey: 'exercise.attempt.advisory_requested', redelivered: false },
      }) as unknown as ConsumeMessage;
    await target.handle(channel as never, message('writing_task'));
    await target.handle(channel as never, message('read_aloud'));
    expect(executed).toEqual([new SpeechReviewCommand(ATTEMPT)]);
    expect(acks).toEqual(['ack', 'ack']);
  });
});

describe('HttpAdvisoryAttemptsClient', () => {
  const client = new HttpAdvisoryAttemptsClient('http://engine', 'token');
  const answer = (status: number, body: unknown = {}) => ({ ok: status < 300, status, json: async () => body }) as Response;
  afterEach(() => jest.restoreAllMocks());

  it('asks for the subject under speech_review and sends the review with its answers', async () => {
    const fetched = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => answer(200, result()));
    await client.getSpeechSubject(ATTEMPT);
    expect(String(fetched.mock.calls[0]![0])).toBe(`http://engine/api/v1/internal/attempts/${ATTEMPT}/ai-review-subject?capability=speech_review`);

    await client.putAdvisory(ATTEMPT, { status: 'ready', ...unheardReview([{ prompt: prompt(1), marked: null, words: [] }]) }, null);
    expect(JSON.parse(fetched.mock.calls[1]![1]!.body as string)).toEqual({
      status: 'ready',
      items: [],
      summary: null,
      marks: null,
      verdict: null,
      speech: { prompts: [{ itemId: 'p1', status: 'unclear', words: [], marks: [] }], speechMarks: [] },
    });

    await client.putAdvisory(ATTEMPT, { status: 'refused', reason: 'quota_exhausted', availableAt: new Date('2027-01-14T00:00:00Z') }, null);
    expect(JSON.parse(fetched.mock.calls[2]![1]!.body as string)).toMatchObject({ availableAt: '2027-01-14T00:00:00.000Z' });
  });

  it('takes a body the engine cannot read for a refusal, and an outage for something to retry', async () => {
    const refused: AdvisoryToWrite = { status: 'failed', errorCode: 'x' };
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => answer(400));
    expect(await client.putAdvisory(ATTEMPT, refused, null)).toEqual({ written: false, code: 'HTTP_400' });
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => answer(503));
    await expect(client.putAdvisory(ATTEMPT, refused, null)).rejects.toThrow('503');
  });
});
