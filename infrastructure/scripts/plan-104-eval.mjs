// Plan 104, Н4: runs the labelled set through the two reviews and counts the threshold of OQ-196.
//
//   node infrastructure/scripts/plan-104-eval.mjs subjects                 free: engine's view of every work
//   node infrastructure/scripts/plan-104-eval.mjs synth|hear|written|spoken [--paid] [--only id,id]
//                                                 [--limit n] [--concurrency n] [--prompt version]
//                                                 [--per-day 20]
//   node infrastructure/scripts/plan-104-eval.mjs next --paid              the next day's share: spoken, then written
//   node infrastructure/scripts/plan-104-eval.mjs score [--prompt-written v] [--prompt-spoken v] [--remarks]
//
// Without --paid nobody is called: the sizes of what would be sent are printed. Order: subjects →
// synth → hear → written, spoken → score. Every answer is saved as it comes to ../plan-104-live/n4/
// (outside the repository: live transcripts never go into git), and a run asks only for what is
// missing — so a stopped run goes on where it stopped, and a new prompt pays for the reviews alone.
//
// The dev key of Gemini is a free one: 20 calls a day, renewed at midnight in California (09:00 in Oslo).
// `written` and `spoken` count what the ledger shows since then, repeats and other agents' calls
// included, and stop at --per-day. Written answers go in a mixed order, so that every day's part
// holds every exercise.
//
// How the threshold is counted, settled before the first run:
//   agreement      — the model's mark is the true one; at least 85 %
//   false «yes»    — the model says «yes» where the truth is «partly» or «no», out of those; at most 10 %
//   truth          — the mark all three agree on (intended, Н2, Н3); the 18 disputed are left out.
//                    A second count adds the 15 where Н2 and Н3 agree, by their mark; the first decides
//   not made out   — no mark is given (Р4), so such an answer is in neither count; its share is printed
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const repo = path.resolve(import.meta.dirname, '../..');
const set = path.join(repo, 'infrastructure/eval/plan-104-set');
const live = path.join(repo, '..', 'plan-104-live');
const out = path.join(live, 'n4');
const COURSE = 'deaa2a6a-2377-52e1-8c3f-2d0627431153'; // norsk-it on dev, for its grammar atoms

const [stage, ...args] = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const value = (flag) => (has(flag) ? args[args.indexOf(flag) + 1] : undefined);
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const readSet = (name) => read(path.join(set, name));
const saved = (file) => fs.existsSync(path.join(out, file));
const write = (file, data) => {
  const to = path.join(out, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
};

const written = readSet('written.json');
const synth = readSet('synth.json');
const lives = readSet('live.json');

/** The spoken answers as whole works: a live pass, or the n-th synthesized answer to each prompt. */
function works() {
  const all = new Map();
  const add = (work, exercise, item, id) => {
    if (!all.has(work)) all.set(work, { work, exercise, answers: {} });
    all.get(work).answers[item] = id;
  };
  for (const { id, pass, exercise, item } of lives) add(`live-${String(pass).padStart(2, '0')}`, exercise, item, id);
  const seen = new Map();
  for (const { id, exercise, item } of synth) {
    const n = (seen.get(`${exercise} ${item}`) ?? 0) + 1;
    seen.set(`${exercise} ${item}`, n);
    add(`synth-${exercise}-${n}`, exercise, item, id);
  }
  return [...all.values()];
}

const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const wavOf = (id) => (id.startsWith('L') ? path.join(live, `${id}.wav`) : path.join(out, `${id}.wav`));

function subjects() {
  const exercises = Object.fromEntries(
    Object.values(read(path.join(repo, 'services/content-service/prisma/data/norsk-it/exercises.json'))).flat().map((e) => [e.key, e]),
  );
  const C = 'infrastructure-exercise-engine-service-1';
  write('in-subjects.json', JSON.stringify({ written, spoken: works(), exercises }));
  docker('cp', path.join(out, 'in-subjects.json'), `${C}:/tmp/n4-in.json`);
  // Copied beside the service's packages, or the kernel would not resolve.
  const code = fs.readFileSync(path.join(import.meta.dirname, 'plan-104-eval-subjects.mjs'), 'utf8');
  const made = execFileSync('docker', ['exec', '-i', '-e', 'IN=/tmp/n4-in.json', C, 'node', '--input-type=module', '-'], { input: code, encoding: 'utf8', maxBuffer: 1 << 28 });
  write('subjects.json', made);
  const { written: w, spoken: s } = JSON.parse(made);
  console.log(`${w.length} written works, ${s.length} spoken works, ${s.reduce((n, x) => n + x.subject.prompts.length, 0)} spoken answers`);
  for (const x of w) if (!x.speechTasks.some((t) => t.taskKey === written.find((r) => r.id === x.id).task) || !x.subject.ai.on) console.log(`! ${x.id}: ${x.speechTasks.length} task(s), ai ${x.subject.ai.on}`);
  for (const x of s) if (x.subject.tasks.length !== x.subject.prompts.length || !x.subject.ai.on) console.log(`! ${x.work}: ${x.subject.tasks.length} task(s) of ${x.subject.prompts.length}, ai ${x.subject.ai.on}`);
}

/** Calls of the reviews' model since the free key's day began, whoever made them; one refused for the limit is none. */
function calledToday() {
  const query = `select count(*) from ai_calls c, jsonb_array_elements(c.attempts) a
    where a->>'modelId' = (select primary_model_id from ai_bindings where capability = 'review_advisory')
      and coalesce(a->>'reason', '') not in ('rate_limited', 'breaker_open')
      and c.created_at >= date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles' at time zone 'UTC'`;
  return Number(docker('exec', 'infrastructure-postgres-1', 'psql', '-U', 'ssz_admin', '-d', 'ai_db', '-At', '-c', query));
}

/** Every tenth answer, then every tenth from the second, and so on. */
const mixed = (rows) => rows.map((row, i) => [i % 10, i, row]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , row]) => row);

async function run(stage) {
  const prompt = value('--prompt');
  const ai = 'infrastructure-ai-service-1';
  const version = prompt ?? { written: 'review_direct@3', spoken: 'speech_review@3' }[stage];
  let items;
  if (stage === 'synth') {
    const voiceOf = new Map(works().filter((w) => w.work.startsWith('synth')).flatMap((w, i) => Object.values(w.answers).map((id) => [id, i])));
    items = synth.filter(({ id }) => !saved(`${id}.wav`)).map(({ id, text }) => ({ id, text, voice: voiceOf.get(id) }));
  } else if (stage === 'hear') {
    items = [...lives, ...synth].filter(({ id }) => !saved(`hear/${id}.json`) && fs.existsSync(wavOf(id))).map(({ id }) => ({ id, wav: `/tmp/n4/${id}.wav` }));
  } else {
    items = read(path.join(out, 'subjects.json'))[stage].filter((x) => !saved(`${version}/${x.id ?? x.work}.json`));
    if (stage === 'spoken') {
      items = items
        .filter((x) => Object.values(x.answers).every((id) => saved(`hear/${id}.json`)))
        .map(({ work, answers, subject }) => ({ work, subject, hearings: Object.fromEntries(Object.entries(answers).map(([item, id]) => [item, read(path.join(out, `hear/${id}.json`))])) }));
    } else items = mixed(items);
  }
  const only = value('--only')?.split(',');
  if (only) items = items.filter((x) => only.includes(x.id ?? x.work));
  items = items.slice(0, Number(value('--limit') ?? items.length));
  console.log(`${stage}: ${items.length} to do${has('--paid') ? '' : ' (free: nobody is called)'}`);
  if (items.length === 0) return;
  let budget;
  if (['written', 'spoken'].includes(stage)) {
    const called = calledToday();
    budget = Math.max(0, Number(value('--per-day') ?? 20) - called);
    console.log(`model calls today: ${called}, left: ${budget}`);
    if (has('--paid') && budget === 0) return;
  }

  const input = `in-${stage}-${process.pid}.json`; // two runs of a stage may go side by side
  docker('exec', ai, 'mkdir', '-p', '/tmp/n4');
  if (stage === 'hear') for (const { id } of items) docker('cp', wavOf(id), `${ai}:/tmp/n4/${id}.wav`);
  write(input, JSON.stringify({ stage, paid: has('--paid'), concurrency: Number(value('--concurrency') ?? 1), prompt, course: COURSE, budget, items }));
  docker('cp', path.join(out, input), `${ai}:/tmp/n4/${input}`);

  const child = spawn('docker', ['exec', '-i', '-e', 'RABBITMQ_URL=', '-e', `IN=/tmp/n4/${input}`, ai, 'node', '--input-type=module', '-'], { stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdin.end(fs.readFileSync(path.join(import.meta.dirname, 'plan-104-eval-ai.mjs')));
  for await (const line of readline.createInterface({ input: child.stdout, crlfDelay: Infinity })) {
    if (!line.startsWith('@@')) {
      console.log(line);
      continue;
    }
    const { file, data } = JSON.parse(line.slice(2));
    write(file, typeof data === 'string' ? Buffer.from(data, 'base64') : JSON.stringify(data, null, 1));
  }
}

function score() {
  const intended = readSet('intended/intended.json');
  const h2 = readSet('marks/opus-5.6-high.json');
  const h3 = readSet('marks/opus-5.6-xhigh.json');
  const readAloud = new Set(Object.keys(readSet('intended/scripts.json')));
  const pv = { written: value('--prompt-written') ?? 'review_direct@3', spoken: value('--prompt-spoken') ?? 'speech_review@3' };

  const got = new Map(); // id → { mark, reason } | { unclear: true }
  const spent = { credits: 0, calls: 0, retried: 0 };
  const take = (file) => {
    const answer = read(path.join(out, file));
    spent.credits += answer.credits;
    spent.calls += 1 + answer.failures.length;
    spent.retried += answer.failures.length;
    return answer;
  };
  for (const { id, task } of written) {
    if (!saved(`${pv.written}/${id}.json`)) continue;
    // it-3d-write has two tasks; an answer of the set is labelled for one of them.
    const mark = take(`${pv.written}/${id}.json`).speechMarks.find((m) => m.taskKey === task);
    got.set(id, { mark: mark.result, reason: mark.reason });
  }
  const remarks = [];
  for (const { work, answers } of works()) {
    for (const id of Object.values(answers)) if (saved(`hear/${id}.json`) && read(path.join(out, `hear/${id}.json`)).kind !== 'made_out') got.set(id, { unclear: true });
    if (!saved(`${pv.spoken}/${work}.json`)) continue;
    const answer = take(`${pv.spoken}/${work}.json`);
    for (const { itemKey, result, reason } of answer.review.speech.speechMarks) got.set(answers[itemKey], { mark: result, reason });
    remarks.push(...answer.remarks.map((r) => ({ id: answers[r.itemId], ...r })));
  }

  const agreed = (id) => (intended[id] === h2[id] && h2[id] === h3[id] ? h3[id] : null);
  const labelled = (id) => (h2[id] === h3[id] ? h3[id] : null);
  const groups = {
    'written': written.map((r) => r.id),
    'spoken, all': [...synth, ...lives].map((r) => r.id),
    'spoken, live': lives.map((r) => r.id),
    '  live, read': lives.map((r) => r.id).filter((id) => readAloud.has(id)),
    '  live, free': lives.map((r) => r.id).filter((id) => !readAloud.has(id)),
    '  synthesized': synth.map((r) => r.id),
  };
  const pct = (a, b) => (b === 0 ? '—' : `${((100 * a) / b).toFixed(1)} %`);
  for (const [title, truth] of [['Without the disputed (decides)', agreed], ['With those where Н2 = Н3', labelled]]) {
    console.log(`\n${title}`);
    for (const [name, ids] of Object.entries(groups)) {
      const known = ids.filter((id) => truth(id) !== null);
      const marked = known.filter((id) => got.get(id)?.mark);
      const right = marked.filter((id) => got.get(id).mark === truth(id));
      const notYes = marked.filter((id) => truth(id) !== 'yes');
      const falseYes = notYes.filter((id) => got.get(id).mark === 'yes');
      const unclear = known.filter((id) => got.get(id)?.unclear);
      const passed = marked.length > 0 && right.length / marked.length >= 0.85 && falseYes.length / notYes.length <= 0.1;
      console.log(`${name.padEnd(15)} ${passed ? '✔' : '✘'} agreement ${right.length}/${marked.length} ${pct(right.length, marked.length)}, ` +
        `false «yes» ${falseYes.length}/${notYes.length} ${pct(falseYes.length, notYes.length)}, not made out ${unclear.length}, no answer yet ${known.length - marked.length - unclear.length}`);
    }
  }
  console.log('\nDisagreements (truth → model)');
  const textOf = new Map([...written, ...synth, ...read(path.join(live, 'texts.json'))].map((r) => [r.id, r]));
  for (const [id, { mark, reason }] of [...got].sort()) {
    const t = agreed(id);
    if (mark && t && mark !== t) console.log(`${id} ${textOf.get(id).exercise} ${textOf.get(id).item ?? ''}: ${t} → ${mark} — ${reason}`);
  }
  const kept = remarks.filter((r) => r.ruling === 'kept');
  console.log(`\nSpoken remarks: ${kept.length} kept of ${remarks.length}`);
  if (has('--remarks')) for (const r of remarks) console.log(`${r.id} [${r.ruling}] ${r.aspect}: «${r.fragment}» → «${r.suggestion}» — ${r.comment}\n     ${textOf.get(r.id).text}`);
  console.log(`\n${spent.calls} model calls (${spent.retried} repeated), ${spent.credits.toFixed(1)} credits; hearings not included`);
}

if (stage === 'subjects') subjects();
else if (['synth', 'hear', 'written', 'spoken'].includes(stage)) await run(stage);
else if (stage === 'next') {
  await run('spoken');
  await run('written');
}
else if (stage === 'score') score();
else {
  console.error('Usage: plan-104-eval.mjs subjects | synth | hear | written | spoken | next | score — see the head of the file');
  process.exit(1);
}
