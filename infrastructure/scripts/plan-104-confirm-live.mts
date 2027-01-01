// The learner confirms an advisory review of a written work (plan 104, К4) against the dev stack:
// submit → subject with its speech task → PUT of a made-up review → «I said something else» and
// «I disagree» → self-rating → the cards of the named rules came nearer, their ratings did not move.
//
// Free ONLY with ai-service stopped: running, it would take the hand-in and ask a paid model. The
// script refuses to start otherwise. When ai-service is started later it finds the record settled
// (`ADVISORY_EXISTS`) and asks nobody.
//
// Two cards with made-up keys are put on the learner and removed at the end; the learner's own card of
// the exercise's target is put back as it was.
//
// Usage: node --experimental-strip-types infrastructure/scripts/plan-104-confirm-live.mts
// Env: EMAIL — a learner without a school on Student+; EX — a writing_task in a public course with a
// speech task and a grammar target linked to the catalogue.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const G = 'http://localhost', ENGINE = 'http://localhost:3006/api/v1';
const env = fs.readFileSync(new URL('../.env.dev', import.meta.url), 'utf8');
const TOKEN = env.match(/^INTERNAL_SERVICE_TOKEN=(.*)$/m)![1]!.trim();
const sql = (db: string, q: string) => execFileSync('docker', ['exec', 'infrastructure-postgres-1', 'psql', '-U', 'ssz_admin', '-d', db, '-v', 'ON_ERROR_STOP=1', '-At', '-c', q], { encoding: 'utf8' }).trim();
let bad = 0;
const ok = (c: boolean, m: string, d?: unknown) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) { bad++; console.log(JSON.stringify(d, null, 1)?.slice(0, 2500)); } };
async function http(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let b: any = t; try { b = JSON.parse(t); } catch {}
  return { status: r.status, body: b };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
if (execFileSync('docker', ['ps', '--format', '{{.Names}}'], { encoding: 'utf8' }).includes('ai-service')) {
  throw new Error('ai-service is running: the hand-in would be sent to a paid model. Stop it first.');
}
const EMAIL = process.env.EMAIL ?? 'live-91-w8@example.test', EX = process.env.EX ?? 'e6d0762d-4f07-536a-9b3a-29a8c68c8ab1';
const login = await http('POST', `${G}/api/v1/auth/login`, { email: EMAIL, password: '!Password1234' });
if (login.status !== 200) throw new Error(`login ${login.status} ${JSON.stringify(login.body)}`);
const auth = { authorization: `Bearer ${login.body.accessToken}` };
const base = `${G}/api/v1/exercises/${EX}/attempts`;
const st = await http('POST', base, { language: 'nb' }, auth);
ok(st.status < 300, `start → ${st.status}`, st.body); if (st.status >= 300) process.exit(1);
const id = st.body.attemptId ?? st.body.id;
const user = sql('exercises_db', `select user_id from attempts where id='${id}'`);
const targets = JSON.parse(sql('exercises_db', `select item_targets from attempts where id='${id}'`));
const T = targets.find((t: any) => t.atomType === 'grammar_rule_atom').atomId as string;
const KEPT = 'nb:test-k4.kept', GONE = 'nb:test-k4.withdrawn';
console.log('attempt', id, '| target', T);

type Card = { content_id: string; state: string; due_at: string; stability: number; reps: number };
const cards = () => Object.fromEntries((JSON.parse(sql('learning_db', `select coalesce(json_agg(c),'[]') from srs_review_cards c where user_id='${user}' and content_type='grammar_atom' and content_id in ('${KEPT}','${GONE}','${T}')`)) as Card[]).map((c) => [c.content_id, c]));
const own = sql('learning_db', `select row_to_json(c) from srs_review_cards c where user_id='${user}' and content_type='grammar_atom' and content_id='${T}'`);
const days = (c: Card | undefined) => (c ? (Date.parse(`${c.due_at}Z`) - Date.now()) / 86_400_000 : NaN);
const cleanup = () => {
  sql('learning_db', `delete from srs_review_cards where user_id='${user}' and content_id in ('${KEPT}','${GONE}'); delete from atom_flags where user_id='${user}' and atom_id in ('${KEPT}','${GONE}')`);
  if (own) sql('learning_db', `delete from srs_review_cards where user_id='${user}' and content_type='grammar_atom' and content_id='${T}'; insert into srs_review_cards select * from json_populate_record(null::srs_review_cards, '${own.replaceAll("'", "''")}')`);
};
try {
  const far = `now() at time zone 'utc' + interval '20 days'`;
  for (const key of [KEPT, GONE]) {
    sql('learning_db', `delete from srs_review_cards where user_id='${user}' and content_id='${key}'; insert into srs_review_cards (id,user_id,content_type,content_id,state,due_at,stability,difficulty,reps,last_reviewed_at,updated_at,track) values (gen_random_uuid()::text,'${user}','grammar_atom','${key}','review',${far},20,5,4,now() at time zone 'utc' - interval '2 days',now(),'grammar')`);
  }
  // Strong and just reviewed: the rating alone would send it weeks away.
  sql('learning_db', `update srs_review_cards set state='review', stability=30, difficulty=4, reps=6, scheduled_days=30, due_at=now() at time zone 'utc', last_reviewed_at=now() at time zone 'utc' - interval '30 days' where user_id='${user}' and content_type='grammar_atom' and content_id='${T}'`);
  sql('learning_db', `delete from atom_flags where user_id='${user}' and atom_id in ('${KEPT}','${GONE}','${T}')`);
  const before = cards();

  const text = 'I fjor jobbet jeg med en gammel tjeneste som stoppet hver natt. Først jeg skjønte ikke hvorfor, men jeg leste loggene og fant en minnelekkasje. Jeg har lært at det lønner seg å se på loggene før man endrer koden. Etter det har teamet hatt færre feil, og vi sover bedre om natta. Nå skriver jeg alltid en kort rapport når noe går galt, slik at de andre kan lære av det. '.repeat(3);
  const sub = await http('POST', `${base}/${id}/submit`, { submittedAnswer: { text, ticked: [] }, timeSpentSeconds: 300, locale: 'nb' }, auth);
  ok(sub.status < 300 && sub.body.reviewer === 'advisory' && sub.body.advisory?.status === 'pending', `submit → ${sub.status}, advisory pending`, sub.body);
  if (sub.status >= 300 || sub.body.reviewer !== 'advisory') throw new Error('nothing to confirm');

  const internal = { 'x-internal-token': TOKEN };
  const sj = await http('GET', `${ENGINE}/internal/attempts/${id}/ai-review-subject?capability=review_advisory`, undefined, internal);
  const tasks = sj.body.speechTasks;
  ok(sj.status === 200 && sj.body.subject?.template === 'writing_task' && tasks?.length === 1 && tasks[0].yes && tasks[0].partly, 'the subject carries the speech task with its criteria', sj.body);
  const rubric = sj.body.subject.rubric ?? [];
  const early = await http('PUT', `${base}/${id}/advisory/remarks/0`, { disputed: true }, auth);
  ok(early.status === 404 && early.body.code === 'NO_ADVISORY_REVIEW', 'nothing to dispute while the review is pending', early);

  const remark = (atomId: string, fragment: string) => ({ itemId: 'text', sentenceIndex: 1, aspect: 'grammar', fragment, comment: 'Regelen.', suggestion: 'x', atomRef: { atomType: 'grammar_rule_atom', atomId } });
  const pr = await http('PUT', `${ENGINE}/internal/attempts/${id}/ai-advisory`, {
    status: 'ready', promptVersion: 'review_direct@fake', summary: 'Godt fortalt.',
    items: [remark(KEPT, 'Først jeg skjønte'), remark(GONE, 'har teamet hatt'), remark(T, 'Jeg har lært')],
    marks: rubric.length ? rubric.map((c: any) => ({ criterionId: c.id, mark: 3, reason: 'Alt er med.' })) : null,
    verdict: { outcome: 'approved', decisions: rubric.length ? [] : [{ itemId: 'text', approved: true }] },
    speechMarks: [{ itemKey: tasks[0].itemKey, taskKey: tasks[0].taskKey, result: 'no', reason: 'Du sier ikke hva du lærte.' }, { itemKey: null, taskKey: 'egen.ukjent', result: 'yes', reason: 'x' }],
  }, internal);
  ok(pr.status === 200, `PUT of the review → ${pr.status}`, pr.body);

  const mine = async () => (await http('GET', `${base}/${id}?language=nb`, undefined, auth)).body.advisory;
  let a = await mine();
  ok(a?.suggestedRating === 'GOOD' && a.speechMarks.length === 1 && a.speechMarks[0].result === 'no', 'the learner reads GOOD beside «not done»; an unknown task is dropped', a);

  const dispute = (path: string, disputed: unknown) => http('PUT', `${base}/${id}/advisory/${path}`, { disputed }, auth);
  await dispute('remarks/0', true);
  const back = await dispute('remarks/0', false);
  ok(back.status === 200 && back.body.remarks[0].disputed === false, 'a remark is withdrawn and taken back', back);
  const gone = await dispute('remarks/1', true);
  ok(gone.status === 200 && gone.body.remarks.map((r: any) => r.disputed).join() === 'false,true,false', 'the second remark is withdrawn', gone);
  ok((await dispute('remarks/9', true)).status === 404 && (await dispute('remarks/0', 'yes')).status === 400, 'no such row → 404, not a boolean → 400');

  const rate = await http('POST', `${base}/${id}/self-rating`, { rating: 'GOOD' }, auth);
  ok(rate.status === 200, `self-rating → ${rate.status}`, rate.body);
  const late = await dispute('remarks/0', true);
  ok(late.status === 409 && late.body.code === 'ALREADY_RATED', 'a remark of rated work → 409', late);
  const mark = await dispute('speech-marks/0', true);
  ok(mark.status === 200 && mark.body.speechMarks[0].disputed === true && mark.body.speechMarks[0].result === 'no', 'a task mark is disputed after the rating and stands', mark);
  a = await mine();
  ok(a.remarks[1].disputed && a.speechMarks[0].disputed, 'both are there on the next read', a);

  const flags = () => sql('learning_db', `select string_agg(atom_id, ',' order by atom_id) from atom_flags where user_id='${user}' and attempt_id='${id}' and source='ai_advisory'`);
  for (let i = 0; i < 40 && !(flags() && cards()[T]!.reps > before[T]!.reps); i++) await sleep(500);
  await sleep(1500);
  const after = cards();
  ok(flags() === [KEPT, T].sort().join(','), 'learning was told of the two rules kept, not of the withdrawn one', flags());
  const same = (k: string) => (['state', 'stability', 'reps'] as const).every((f) => after[k]![f] === before[k]![f]);
  ok(days(after[KEPT]) <= 1 && same(KEPT), `the kept rule: due in ${days(before[KEPT]).toFixed(1)} → ${days(after[KEPT]).toFixed(1)} days, rating untouched`, after[KEPT]);
  ok(days(after[GONE]) > 19 && same(GONE), `the withdrawn rule: still due in ${days(after[GONE]).toFixed(1)} days`, after[GONE]);
  ok(after[T]!.reps === before[T]!.reps + 1 && days(after[T]) <= 1, `the exercise's own rule: rated once (stability ${before[T]!.stability} → ${after[T]!.stability}) and due in ${days(after[T]).toFixed(1)} days`, after[T]);
  let weak = '';
  for (let i = 0; i < 20 && !weak; i++) { weak = sql('analytics_db', `select string_agg(atom_id, ',' order by atom_id) from weak_rules_daily where source='ai_advisory' and exercise_id='${EX}' and atom_id like 'nb:test-k4%'`); if (!weak) await sleep(500); }
  ok(weak === KEPT, 'analytics counts the kept rule under `ai_advisory`', weak);
  sql('analytics_db', `delete from weak_rules_daily where atom_id like 'nb:test-k4%'`);
} finally {
  cleanup();
}
console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
