import type { ConsumeMessage } from 'amqplib';
import type { CommandBus } from '@nestjs/cqrs';
import type { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../config/configuration.js';
import type { AiGateway, GatewayCall } from '../../gateway/application/ai-gateway.js';
import type { GatewayInput } from '../../gateway/application/model-router.js';
import type { CallContext } from '../../ledger/domain/ai-call.js';
import { Result } from '../../../shared/kernel/result.js';
import { AI_FEATURE_KEYS, featureKeyOf } from '../../access/domain/entitlement.js';
import { findCapability } from '../catalog.js';
import type { AtomCatalogResolver } from '../grammar-atoms/application/atom-catalog.resolver.js';
import type { AtomCatalog } from '../grammar-atoms/domain/atom-catalog.js';
import type { DraftWriteMeta, ReviewSubjectResult, TranslateSubject } from '../review-draft/application/ports/review-attempts.client.js';
import { LearnerPayerResolver } from '../review-direct/application/learner-payer.resolver.js';
import type { ILearnerLanguageReader } from '../review-direct/application/ports/learner-language.reader.js';
import { REVIEW_DIRECT_PROMPT_VERSIONS } from '../review-direct/prompts/prompts.js';
import { AdvisoryReviewCommand } from './application/advisory-review/advisory-review.command.js';
import { AdvisoryReviewHandler } from './application/advisory-review/advisory-review.handler.js';
import { AdvisoryWriter } from './application/advisory-writer.js';
import { SELF_STUDY_ADVISORY_SURFACE } from './application/call-settlement.js';
import type { AdvisoryToWrite, IAdvisoryAttemptsClient } from './application/ports/advisory-attempts.client.js';
import { HttpAdvisoryAttemptsClient } from './infrastructure/http-advisory-attempts.client.js';
import { AdvisoryRequestedConsumer } from './presentation/events/advisory-requested.consumer.js';
import { REVIEW_ADVISORY } from './review-advisory.capability.js';

// Plan 91, 1.8-91, step 3.

jest.mock('amqp-connection-manager', () => ({ __esModule: true, default: { connect: jest.fn() } }));

const ATTEMPT = 'a0000000-0000-4000-8000-000000000003';
const LEARNER = 'c8655ecd-0000-4000-8000-000000000001';
const SCHOOL = 'f3ced490-5f8b-4d04-bd05-45ab1a101ff8';

const subjectResult = (
  over: Partial<ReviewSubjectResult> = {},
  ai = { on: true, checks: { grammar: true, order: false, lexis: true } },
): ReviewSubjectResult => ({
  attemptId: ATTEMPT,
  userId: LEARNER,
  schoolId: null,
  templateCode: 'translate_to_target',
  skip: null,
  subject: {
    template: 'translate',
    langs: { explain: 'Russisk', target: 'Norsk' },
    ai,
    sentences: [
      { itemId: 's1', direction: 'to_target', source: 'Я живу здесь три года.', refs: ['Jeg har bodd her i tre år'], answer: 'Jeg bor her i tre år' },
      { itemId: 's2', direction: 'to_target', source: 'Она читает.', refs: ['Hun leser'], answer: 'Hun leser' },
    ],
  },
  ...over,
});

const MODEL = {
  model: { id: 'model-1', providerId: 'provider-1', providerModelId: 'fake-1' },
  provider: { code: 'fake' },
};
const BINDING = { promptVersion: 'review_direct@2' };
const recorded = { callId: 'call-1', cost: null, credits: '0' };

const answered = (data: unknown): GatewayCall =>
  ({
    routed: Result.ok({
      result: { output: { kind: 'structured', data }, usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } },
      model: MODEL,
      role: 'primary',
      binding: BINDING,
      attempts: [],
    }),
    recorded,
    latencyMs: 5,
  }) as unknown as GatewayCall;

const failedWith = (code: string): GatewayCall =>
  ({
    routed: Result.fail({ kind: 'error', error: { code, message: code }, model: MODEL, role: 'primary', binding: BINDING, raw: null, attempts: [] }),
    recorded,
    latencyMs: 5,
  }) as unknown as GatewayCall;

const notRouted = (failure: Record<string, unknown>): GatewayCall =>
  ({ routed: Result.fail({ binding: BINDING, attempts: [], ...failure }), recorded, latencyMs: 1 }) as unknown as GatewayCall;

const RETURNED = {
  items: [{ sentenceIndex: 1, aspect: 'grammar', fragment: 'bor', comment: ' Here you need the perfect. ', suggestion: 'har bodd' }],
  decisions: { sentence_1: false, sentence_2: true },
  outcome: 'returned',
  summary: ' One tense to fix. ',
};

type Answer = 'ok' | 'throws' | { code: string };

interface Setup {
  subject?: ReviewSubjectResult | null | 'throws';
  call?: GatewayCall;
  language?: string | null | 'throws';
  put?: Answer[];
  atoms?: AtomCatalog;
  version?: string;
}

function setup({
  subject = subjectResult(),
  call = answered(RETURNED),
  language = 'en',
  put = ['ok'],
  atoms = [],
  version = 'review_direct@2',
}: Setup = {}) {
  const calls: Array<{ capability: string; context: CallContext; request: ReturnType<Extract<GatewayInput, Function>> }> = [];
  const gateway = {
    call: async (capability: string, context: CallContext, input: GatewayInput) => {
      calls.push({ capability, context, request: typeof input === 'function' ? input(version) : input });
      return call;
    },
  } as unknown as AiGateway;

  const writes: Array<{ advisory: AdvisoryToWrite; meta: DraftWriteMeta | null }> = [];
  const puts = [...put];
  const attempts: IAdvisoryAttemptsClient = {
    getSubject: async () => {
      if (subject === 'throws') throw new Error('engine down');
      return subject;
    },
    getSpeechSubject: async () => null,
    putAdvisory: async (_id, advisory, meta) => {
      const next = puts.shift() ?? 'ok';
      if (next === 'throws') throw new Error('engine down');
      writes.push({ advisory, meta });
      return next === 'ok' ? { written: true } : { written: false, code: next.code };
    },
  };
  const learners: ILearnerLanguageReader = {
    explanationLanguage: async () => {
      if (language === 'throws') throw new Error('profiles down');
      return language;
    },
  };
  const catalogs = { forLearner: jest.fn(async () => atoms) };
  const handler = new AdvisoryReviewHandler(
    gateway,
    new LearnerPayerResolver(),
    attempts,
    learners,
    new AdvisoryWriter(attempts, 0),
    catalogs as unknown as AtomCatalogResolver,
  );
  return { handler, calls, writes, catalogs };
}

const command = () => new AdvisoryReviewCommand(ATTEMPT, LEARNER, 'translate_to_target');

describe('review_advisory capability', () => {
  it("is sold under its own key and reuses review_direct's prompt versions", () => {
    expect(findCapability('review_advisory')).toBe(REVIEW_ADVISORY);
    expect(featureKeyOf('review_advisory')).toBe('ai.review_advisory');
    expect(AI_FEATURE_KEYS).toContain('ai.review_advisory');
    expect(REVIEW_ADVISORY.promptVersions).toEqual(REVIEW_DIRECT_PROMPT_VERSIONS);
    expect(REVIEW_ADVISORY.requiredFeatures).toEqual({ structuredOutput: 'json_mode' });
  });
});

describe('AdvisoryReviewHandler', () => {
  it("reviews the learner's work under the learner as payer, on its own surface, and writes the review", async () => {
    const { handler, calls, writes } = setup();

    expect(await handler.execute(command())).toEqual({ kind: 'settled', status: 'ready', cause: null, remarks: 1, aiCallId: 'call-1' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.capability).toBe('review_advisory');
    expect(calls[0]!.context).toEqual({
      payer: { type: 'user', id: LEARNER },
      actor: { userId: LEARNER, role: null },
      surface: SELF_STUDY_ADVISORY_SURFACE,
    });
    expect(SELF_STUDY_ADVISORY_SURFACE).toBe('self_study_advisory');
    // review_direct's prompt for a learner alone, in the learner's language.
    expect(calls[0]!.request.system).toMatch(/^You review .* for a learner who studies without a teacher\./);
    expect(calls[0]!.request.system).toContain('English');
    expect(writes).toEqual([
      {
        advisory: {
          status: 'ready',
          items: [{ itemId: 's1', sentenceIndex: 1, aspect: 'grammar', fragment: 'bor', comment: 'Here you need the perfect.', suggestion: 'har bodd' }],
          summary: 'One tense to fix.',
          marks: null,
          verdict: {
            outcome: 'returned',
            decisions: [
              { itemId: 's1', approved: false },
              { itemId: 's2', approved: true },
            ],
          },
        },
        meta: { aiCallId: 'call-1', providerId: 'provider-1', modelId: 'model-1', promptVersion: 'review_direct@2' },
      },
    ]);
  });

  describe('what the confirmation sends on (plan 104, К4)', () => {
    const ATOM = 'nb:perfektum';
    const atoms: AtomCatalog = [{ atomId: ATOM, status: 'in_queue', ruleTitle: 'Tenses', title: 'Perfect', description: null }];
    const task = (itemKey: string | null, taskKey: string) => ({ itemKey, taskKey, yes: 'done', partly: 'half' });
    const subject = subjectResult({
      courseId: 'course-1',
      // `s9` is not among the sentences the model is shown.
      speechTasks: [task('s9', 'avslutte'), task('s1', 'forstaa.bekrefte'), task(null, 'be.raad')],
    });
    const REVIEWED = {
      ...RETURNED,
      items: [
        { ...RETURNED.items[0], atomId: ATOM },
        { ...RETURNED.items[0], atomId: 'nb:invented' },
      ],
      tasks: { task_1: { reason: ' You asked back. ', result: 'yes' }, task_2: { reason: 'No question.', result: 'no' } },
    };

    it('asks with the rules the learner has reached and the tasks, and writes both', async () => {
      const { handler, calls, writes, catalogs } = setup({ subject, atoms, call: answered(REVIEWED), version: 'review_direct@3' });
      await handler.execute(command());

      expect(catalogs.forLearner).toHaveBeenCalledWith({ userId: LEARNER, courseId: 'course-1', language: 'en' });
      expect(calls[0]!.request.system).toContain(ATOM);
      expect(calls[0]!.request.system).toContain('tasks.task_K');
      const advisory = writes[0]!.advisory as Extract<AdvisoryToWrite, { status: 'ready' }>;
      expect(advisory.items.map((i) => i.atomRef)).toEqual([{ atomType: 'grammar_rule_atom', atomId: ATOM }, null]);
      expect(advisory).toMatchObject({
        speechMarks: [
          { itemKey: 's1', taskKey: 'forstaa.bekrefte', result: 'yes', reason: 'You asked back.' },
          { itemKey: null, taskKey: 'be.raad', result: 'no', reason: 'No question.' },
        ],
      });
    });

    it('marks no task while the binding still names a version that does not ask for them', async () => {
      const { handler, calls, writes } = setup({ subject, version: 'review_direct@2' });
      expect(await handler.execute(command())).toMatchObject({ kind: 'settled', status: 'ready' });
      expect(calls[0]!.request.system).not.toContain('tasks.task_K');
      expect(writes[0]!.advisory).toMatchObject({ speechMarks: [] });
    });

    it('reads no catalogue when no grammar aspect is checked', async () => {
      const { handler, catalogs } = setup({ subject: subjectResult({}, { on: true, checks: { grammar: false, order: false, lexis: true } }) });
      await handler.execute(command());
      expect(catalogs.forLearner).not.toHaveBeenCalled();
    });

    it('carries the marks of a text work in the body, beside the verdict', async () => {
      const fetched = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
      try {
        const speechMarks = [{ itemKey: null, taskKey: 'be.raad', result: 'no' as const, reason: 'r' }];
        const verdict = { outcome: 'approved' as const, decisions: [] };
        await new HttpAdvisoryAttemptsClient('http://engine', 't').putAdvisory(
          ATTEMPT,
          { status: 'ready', items: [], summary: 's', marks: null, verdict, speechMarks },
          null,
        );
        expect(JSON.parse(fetched.mock.calls[0]![1]!.body as string)).toEqual({
          status: 'ready', items: [], summary: 's', marks: null, verdict, speechMarks,
        });
      } finally {
        fetched.mockRestore();
      }
    });
  });

  it("asks without a language when the learner's profile is unreadable", async () => {
    const { handler, calls } = setup({ language: 'throws' });
    expect(await handler.execute(command())).toMatchObject({ kind: 'settled', status: 'ready' });
    expect(calls).toHaveLength(1);
  });

  it.each<[string, ReviewSubjectResult | null, string]>([
    ['unknown attempt', null, 'attempt_not_found'],
    ['a record settled already (a redelivery)', subjectResult({ skip: 'ADVISORY_EXISTS', subject: null }), 'advisory_exists'],
    ['an attempt no advisory was asked for', subjectResult({ skip: 'NO_ADVISORY_REQUESTED', subject: null }), 'no_advisory_requested'],
    ["a school's work", subjectResult({ schoolId: SCHOOL }), 'school_work'],
    ['no subject', subjectResult({ subject: null }), 'no_subject'],
  ])('skips %s: no model, nothing written', async (_label, subject, reason) => {
    const { handler, calls, writes } = setup({ subject });
    expect(await handler.execute(command())).toEqual({ kind: 'skipped', reason });
    expect(calls).toHaveLength(0);
    expect(writes).toHaveLength(0);
  });

  it.each<[string, ReviewSubjectResult, string]>([
    ['a template without a prompt', subjectResult({ skip: 'TEMPLATE_NOT_SUPPORTED', subject: null }), 'template_not_supported'],
    ['an exercise gone from content', subjectResult({ skip: 'EXERCISE_GONE', subject: null }), 'exercise_gone'],
    ['AI switched off by the author', subjectResult({}, { on: false, checks: { grammar: true, order: true, lexis: true } }), 'ai_off'],
    ['every check off', subjectResult({}, { on: true, checks: { grammar: false, order: false, lexis: false } }), 'no_checks'],
  ])('settles %s as failed, asking no model, so the screen stops waiting', async (_label, subject, cause) => {
    const { handler, calls, writes } = setup({ subject });
    expect(await handler.execute(command())).toEqual({ kind: 'settled', status: 'failed', cause, remarks: 0, aiCallId: null });
    expect(calls).toHaveLength(0);
    expect(writes).toEqual([{ advisory: { status: 'failed', errorCode: cause }, meta: null }]);
  });

  it('settles blank work as failed without a call', async () => {
    const blank = subjectResult();
    (blank.subject as TranslateSubject).sentences.forEach((s) => (s.answer = ' '));
    const { handler, calls, writes } = setup({ subject: blank });
    expect(await handler.execute(command())).toMatchObject({ kind: 'settled', status: 'failed', cause: 'empty_answer' });
    expect(calls).toHaveLength(0);
    expect(writes).toHaveLength(1);
  });

  it.each<[string, GatewayCall, 'refused' | 'failed', string]>([
    ['the key off for the learner', notRouted({ kind: 'refused', code: 'not_entitled' }), 'refused', 'not_entitled'],
    ['the AI switched off by policy', notRouted({ kind: 'refused', code: 'ai_disabled' }), 'refused', 'ai_disabled'],
    ['the capability not bound', notRouted({ kind: 'disabled', binding: null }), 'refused', 'disabled'],
    ['every model skipped', notRouted({ kind: 'unavailable' }), 'failed', 'unavailable'],
    ['the tariff unreadable', notRouted({ kind: 'gate_unavailable' }), 'failed', 'gate_unavailable'],
  ])('settles the record when no model was asked — %s; nothing is closed', async (_label, call, status, cause) => {
    const { handler, writes } = setup({ call });
    expect(await handler.execute(command())).toEqual({ kind: 'settled', status, cause, remarks: 0, aiCallId: 'call-1' });
    expect(writes).toEqual([
      {
        advisory: status === 'refused' ? { status, reason: cause, availableAt: null } : { status, errorCode: cause },
        // Not bound → no prompt version either.
        meta: { aiCallId: 'call-1', providerId: null, modelId: null, promptVersion: cause === 'disabled' ? null : 'review_direct@2' },
      },
    ]);
  });

  it('says when the reviews come back once the credits are spent', async () => {
    const periodEnd = new Date('2027-01-14T00:00:00Z');
    const { handler, writes } = setup({ call: notRouted({ kind: 'refused', code: 'quota_exhausted', periodEnd }) });
    expect(await handler.execute(command())).toMatchObject({ kind: 'settled', status: 'refused', cause: 'quota_exhausted' });
    expect(writes[0]!.advisory).toEqual({ status: 'refused', reason: 'quota_exhausted', availableAt: periodEnd });
  });

  it('records a failed call without text', async () => {
    const { handler, writes } = setup({ call: failedWith('timeout') });
    expect(await handler.execute(command())).toEqual({ kind: 'settled', status: 'failed', cause: 'timeout', remarks: 0, aiCallId: 'call-1' });
    expect(writes[0]!.advisory).toEqual({ status: 'failed', errorCode: 'timeout' });
    expect(writes[0]!.meta).toMatchObject({ providerId: 'provider-1', modelId: 'model-1' });
  });

  it('retries a write the engine could not take, once, without asking the model again', async () => {
    const { handler, calls, writes } = setup({ put: ['throws', 'ok'] });
    expect(await handler.execute(command())).toMatchObject({ kind: 'settled', status: 'ready' });
    expect(calls).toHaveLength(1);
    expect(writes).toHaveLength(1);
  });

  it('reports a write lost after the retry; the learner still rates alone', async () => {
    const { handler, calls } = setup({ put: ['throws', 'throws'] });
    expect(await handler.execute(command())).toEqual({ kind: 'write_lost', aiCallId: 'call-1' });
    expect(calls).toHaveLength(1);
  });

  it('settles as failed a ready review the engine cannot read', async () => {
    const { handler, writes } = setup({ put: [{ code: 'INVALID_VERDICT' }, 'ok'] });
    expect(await handler.execute(command())).toEqual({
      kind: 'settled',
      status: 'failed',
      cause: 'engine_invalid_verdict',
      remarks: 0,
      aiCallId: 'call-1',
    });
    expect(writes.map((w) => w.advisory.status)).toEqual(['ready', 'failed']);
  });

  it('leaves a record settled meanwhile as it is', async () => {
    const { handler, writes } = setup({ put: [{ code: 'ADVISORY_EXISTS' }] });
    expect(await handler.execute(command())).toEqual({ kind: 'refused_by_engine', code: 'ADVISORY_EXISTS', aiCallId: 'call-1' });
    expect(writes).toHaveLength(1);
  });

  it('throws when the engine cannot say what to review, so the consumer redelivers', async () => {
    const { handler, calls } = setup({ subject: 'throws' });
    await expect(handler.execute(command())).rejects.toThrow('engine down');
    expect(calls).toHaveLength(0);
  });
});

describe('AdvisoryRequestedConsumer', () => {
  const message = (body: unknown, redelivered = false): ConsumeMessage =>
    ({
      content: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)),
      fields: { routingKey: 'exercise.attempt.advisory_requested', redelivered },
    }) as unknown as ConsumeMessage;

  function consumer(execute: (command: AdvisoryReviewCommand) => Promise<unknown>) {
    const executed: AdvisoryReviewCommand[] = [];
    const bus = {
      execute: async (command: AdvisoryReviewCommand) => {
        executed.push(command);
        return execute(command);
      },
    } as unknown as CommandBus;
    const acks: string[] = [];
    const channel = {
      ack: () => acks.push('ack'),
      nack: (_m: unknown, _all: boolean, requeue: boolean) => acks.push(requeue ? 'requeue' : 'drop'),
    };
    return { target: new AdvisoryRequestedConsumer({ get: () => undefined } as unknown as ConfigService<AppConfig>, bus), executed, acks, channel };
  }

  const payload = { attemptId: ATTEMPT, userId: LEARNER, exerciseId: 'e1', templateCode: 'writing_task', submittedAt: '2026-12-05T10:00:00.000Z' };

  it('runs the command for the attempt and acks', async () => {
    const { target, executed, acks, channel } = consumer(async () => ({ kind: 'skipped', reason: 'advisory_exists' }));
    await target.handle(channel as never, message({ eventId: 'ev-1', payload }));
    expect(executed).toEqual([new AdvisoryReviewCommand(ATTEMPT, LEARNER, 'writing_task')]);
    expect(acks).toEqual(['ack']);
  });

  it('leaves a live answer to the speech review’s own queue', async () => {
    const { target, executed, acks, channel } = consumer(async () => ({}));
    await target.handle(channel as never, message({ payload: { ...payload, templateCode: 'read_aloud' } }));
    expect(executed).toHaveLength(0);
    expect(acks).toEqual(['ack']);
  });

  it('drops a malformed message', async () => {
    const { target, executed, acks, channel } = consumer(async () => ({}));
    await target.handle(channel as never, message({ payload: { attemptId: ATTEMPT } }));
    await target.handle(channel as never, message('{not json'));
    expect(executed).toHaveLength(0);
    expect(acks).toEqual(['drop', 'drop']);
  });

  it('requeues a failure once, then drops it', async () => {
    const { target, acks, channel } = consumer(async () => {
      throw new Error('engine down');
    });
    await target.handle(channel as never, message({ payload }));
    await target.handle(channel as never, message({ payload }, true));
    expect(acks).toEqual(['requeue', 'drop']);
  });
});
