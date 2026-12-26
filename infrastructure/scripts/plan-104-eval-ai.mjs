// Plan 104, Н4: the paid half of the threshold run. Runs inside the ai-service container without
// RabbitMQ; called by plan-104-eval.mjs, which passes the work left to do and saves each line back.
//
// Models are called by name (`ModelCaller`: the platform pays, surface `admin_eval`, no quota, no
// breaker, no fallback) with the binding's prompt version, limits and timeout, so nothing of a
// learner's allowance is spent. The hearing and the review are the service's own code.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const at = (p) => import(pathToFileURL(`${process.cwd()}/dist/src/${p}.js`).href);
const cap = 'modules/capabilities';
const { Result } = await at('shared/kernel/result');
const { AppModule } = await at('app.module');
const { ModelCaller } = await at('modules/gateway/application/model-caller');
const { AiGateway } = await at('modules/gateway/application/ai-gateway');
const { BINDING_SOURCE } = await at('modules/registry/application/ports/binding.source');
const { PLATFORM_PAYER } = await at('modules/access/domain/payer');
const { LiveSpeechHearing } = await at(`${cap}/speech-review/application/live-speech-hearing`);
const { toSpeechReview, toSpeechReviewInput } = await at(`${cap}/speech-review/domain/speech-review`);
const { ruleOnRemark } = await at(`${cap}/speech-review/domain/remark-filter`);
const { speechReviewRequest } = await at(`${cap}/speech-review/prompts/prompts`);
const { toDirectSubject } = await at(`${cap}/review-direct/application/direct-subject`);
const { toDirectReview } = await at(`${cap}/review-direct/domain/direct-review`);
const { directReviewRequest } = await at(`${cap}/review-direct/prompts/prompts`);
const { tasksOn, toSpeechTaskMarks } = await at(`${cap}/speech-tasks/domain/speech-tasks`);
const { unaskable } = await at(`${cap}/review-draft/application/review-input`);
const { COURSE_ATOM_CATALOG_READER } = await at(`${cap}/grammar-atoms/application/ports/grammar-atoms.readers`);
const { MAX_CATALOG_ATOMS } = await at(`${cap}/grammar-atoms/domain/atom-catalog`);

const { stage, paid, concurrency, prompt, course, budget, items } = JSON.parse(readFileSync(process.env.IN, 'utf8'));
const { NestFactory } = createRequire(`${process.cwd()}/dist/src/main.js`)('@nestjs/core');
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
app.useLogger(['error', 'warn']);
const get = (token) => app.get(token, { strict: false });
const caller = get(ModelCaller);
const context = { payer: PLATFORM_PAYER, actor: null, surface: 'admin_eval' };
const save = (file, data) => process.stdout.write(`@@${JSON.stringify({ file, data })}\n`);
const say = (line) => process.stdout.write(`${line}\n`);

// Longer than the service's own: on the free key a call turned away is one of the day's twenty.
const WAITS_MS = [45_000, 90_000, 180_000, 180_000];
const PASSING = new Set(['overloaded', 'rate_limited', 'unavailable']);
let stop = null;
/** Language-model calls left today; a repeated call spends one too. */
let left = budget;

async function bound(capability, modality) {
  const binding = await get(BINDING_SOURCE).get(capability);
  if (!binding) throw new Error(`${capability} is not bound`);
  const model = await caller.resolve(binding.primaryModelId, modality);
  if (model.isFail) throw new Error(`${capability}: ${JSON.stringify(model.error)}`);
  return { binding, model: model.value };
}

/** Runs the items, several at once, until done or a daily limit is met. */
async function each(work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (queue.length > 0 && !stop) await work(queue.shift());
  }));
}

/** One review. A busy model is waited for; an unusable answer is asked for once more, and counted. */
async function ask(capability, { binding, model }, request) {
  let credits = 0;
  const failures = [];
  for (let round = 0; ; round++) {
    if (left <= 0) {
      stop = 'the day\'s calls are spent';
      return null;
    }
    left -= 1;
    const { outcome, recorded, latencyMs } = await caller.call(capability, context, model, prompt ?? binding.promptVersion, request);
    credits += Number(recorded.credits ?? 0);
    if (outcome.kind === 'ok') return { data: outcome.result.output.data, credits, failures, latencyMs, callId: recorded.callId };
    failures.push(outcome.error.code);
    if (outcome.error.code === 'rate_limited') {
      stop = `rate_limited: ${outcome.error.message}`;
      return null;
    }
    const again = PASSING.has(outcome.error.code) ? WAITS_MS[round] : failures.length <= 2 ? 1_000 : undefined;
    if (again === undefined) return { data: null, credits, failures, latencyMs, callId: recorded.callId };
    await sleep(again);
  }
}

/** The course's atoms, all as reached: the same list in every run. */
async function catalogue() {
  const atoms = await get(COURSE_ATOM_CATALOG_READER).catalog(course, 'ru');
  return atoms.slice(0, MAX_CATALOG_ATOMS).map(({ atomId, ruleTitle, title, description }) => ({ atomId, status: 'covered', ruleTitle, title, description }));
}

if (stage === 'synth') {
  const gateway = get(AiGateway);
  const voices = await gateway.voicesOf('reference_synthesis', 'nb');
  say(`voices: ${voices.join(', ')}`);
  await each(async ({ id, text, voice }) => {
    if (!paid) return say(`${id}: ${text.length} characters, ${voices[voice % voices.length]}`);
    const { routed, recorded } = await gateway.callSynthesis('reference_synthesis', context, { text, language: 'nb', voice: voices[voice % voices.length] });
    if (routed.isFail) return say(`${id}: ✘ ${JSON.stringify(routed.error.error?.code ?? routed.error.kind)}`);
    const { audio, audioMs } = routed.value.result;
    save(`${id}.wav`, Buffer.from(audio.data).toString('base64'));
    say(`${id}: ${audioMs} ms, ${recorded.credits} credits`);
  });
}

if (stage === 'hear') {
  const agents = {
    speech_review_hearing: await bound('speech_review_hearing', 'speech'),
    speech_review_second_hearing: await bound('speech_review_second_hearing', 'speech'),
  };
  say(Object.entries(agents).map(([a, { model }]) => `${a}: ${model.model.providerModelId}`).join('; '));
  // The gateway LiveSpeechHearing expects, over the named models.
  let credits = 0;
  const hearing = new LiveSpeechHearing({
    admits: async () => Result.ok(undefined),
    callSpeech: async (agent, _context, request) => {
      const { model } = agents[agent];
      const { outcome, recorded } = await caller.callSpeech(agent, context, model, request);
      credits += Number(recorded.credits ?? 0);
      return {
        recorded,
        routed: outcome.kind === 'ok'
          ? Result.ok({ result: outcome.result, model })
          : Result.fail({ kind: 'error', error: outcome.error, raw: outcome.raw, model }),
      };
    },
  });
  await each(async ({ id, wav }) => {
    const bytes = new Uint8Array(readFileSync(wav));
    if (!paid) return say(`${id}: ${Math.round((bytes.length - 44) / 32)} ms`);
    credits = 0;
    const heard = await hearing.hear(context, 'nb', bytes);
    say(`${id}: ${heard.kind} ${heard.reason ?? heard.errorCode ?? ''} ${Math.round((heard.share ?? 0) * 100)} %, ${credits.toFixed(2)} credits`);
    if (heard.kind === 'made_out' || heard.kind === 'unclear') save(`hear/${id}.json`, { ...heard, credits });
  });
}

if (stage === 'written') {
  const agent = await bound('review_advisory', 'llm');
  const catalog = await catalogue();
  const version = prompt ?? agent.binding.promptVersion;
  say(`${agent.model.model.providerModelId}, ${version}, ${catalog.length} grammar atoms`);
  await each(async ({ id, subject, speechTasks }) => {
    const refused = unaskable(subject);
    if (refused) return say(`${id}: ✘ not askable — ${refused}`);
    const prepared = toDirectSubject(subject, 'ru');
    const tasks = tasksOn(speechTasks, prepared.input.sentences);
    const request = directReviewRequest(version, prepared, 'self_study', { catalog, tasks });
    if (!paid) return say(`${id}: ${tasks.length} task(s), ${request.system.length + JSON.stringify(request.messages).length} characters`);
    const answer = await ask('review_advisory', agent, request);
    if (!answer) return;
    const { data, ...meta } = answer;
    if (data === null) return say(`${id}: ✘ ${meta.failures.join(', ')}`);
    save(`${version}/${id}.json`, { ...meta, review: toDirectReview(data, prepared.input, catalog), speechMarks: toSpeechTaskMarks(tasks, data.tasks) });
    say(`${id}: ${meta.credits.toFixed(2)} credits, ${meta.latencyMs} ms ${meta.failures.join(', ')}`);
  });
}

if (stage === 'spoken') {
  const agent = await bound('speech_review', 'llm');
  const catalog = await catalogue();
  const version = prompt ?? agent.binding.promptVersion;
  say(`${agent.model.model.providerModelId}, ${version}, ${catalog.length} grammar atoms`);
  await each(async ({ work, subject, hearings }) => {
    const heard = subject.prompts.map((p) => {
      const h = hearings[p.itemId];
      return { prompt: p, marked: h.kind === 'made_out' ? h.marked : null, words: h.words };
    });
    const input = toSpeechReviewInput(subject, heard, { target: 'Norwegian Bokmål', comment: 'Russian' });
    const request = speechReviewRequest(version, input, catalog);
    if (!paid) return say(`${work}: ${input.answers.length} answer(s), ${input.tasks.length} task(s), ${request.system.length + JSON.stringify(request.messages).length} characters`);
    if (input.answers.length === 0) return say(`${work}: nothing made out, not asked`);
    const answer = await ask('speech_review', agent, request);
    if (!answer) return;
    const { data, ...meta } = answer;
    if (data === null) return say(`${work}: ✘ ${meta.failures.join(', ')}`);
    const remarks = data.items.map((r) => {
      const { prompt: p, words } = input.answers[r.answer - 1];
      return { itemId: p.itemId, aspect: r.aspect, fragment: r.fragment, suggestion: r.suggestion, comment: r.comment, ruling: ruleOnRemark(r, words, 'nb').kind };
    });
    save(`${version}/${work}.json`, { ...meta, remarks, review: toSpeechReview(data, input, heard, catalog).review });
    say(`${work}: ${meta.credits.toFixed(2)} credits, ${meta.latencyMs} ms ${meta.failures.join(', ')}`);
  });
}

if (stop) say(`STOPPED: ${stop}`);
if (paid && ['written', 'spoken'].includes(stage)) say(`calls left today: ${Math.max(0, left)}`);
await app.close();
// The last answer may still be on its way out: it is paid for, so it is let through.
await new Promise((done) => process.stdout.write('', done));
process.exit(0);
