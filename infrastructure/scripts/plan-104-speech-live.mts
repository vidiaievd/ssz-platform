// A live answer (plan 104, К1 and К3) against the dev stack: start → recordings → submit (advisory) →
// the agent settles it → then, with this script in the agent's place, subject → PUT → what the learner
// reads → self-rating.
//
// Free: the recordings are a generated tone, which stands 0 dB out of its own noise — the agent finds
// nothing audible in it and asks no model, neither to hear nor to review. The script then reopens the
// record of its own attempt in the database and writes a made-up review. The binding `speech_review`
// has to be on.
//
// Usage: node --experimental-strip-types infrastructure/scripts/plan-104-speech-live.mts
// Env: EMAIL — a learner without a school on Student+; EX — a dialogue of four prompts, each with a
// speech task, in a public course (a school's course sends the work to its teacher). Needs ffmpeg.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
const G = 'http://localhost', ENGINE = 'http://localhost:3006/api/v1';
const env = fs.readFileSync(new URL('../.env.dev', import.meta.url), 'utf8');
const TOKEN = env.match(/^INTERNAL_SERVICE_TOKEN=(.*)$/m)![1]!.trim();
const sql = (db: string, q: string) => execFileSync('docker', ['exec', 'infrastructure-postgres-1', 'psql', '-U', 'ssz_admin', '-d', db, '-At', '-c', q], { encoding: 'utf8' }).trim();
let bad = 0;
const ok = (c: boolean, m: string, d?: unknown) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) { bad++; console.log(JSON.stringify(d, null, 1)?.slice(0, 2500)); } };
async function http(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let b: any = t; try { b = JSON.parse(t); } catch {}
  return { status: r.status, body: b };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const EMAIL = process.env.EMAIL ?? 'live-91-w8@example.test', EX = process.env.EX ?? 'e6f97e21-492c-5c6d-9f41-5aeaf4eb9154';
const login = await http('POST', `${G}/api/v1/auth/login`, { email: EMAIL, password: '!Password1234' });
if (login.status !== 200) throw new Error(`login ${login.status} ${JSON.stringify(login.body)}`);
const auth = { authorization: `Bearer ${login.body.accessToken}` };
const base = `${G}/api/v1/exercises/${EX}/attempts`;
const st = await http('POST', base, { language: 'nb' }, auth);
ok(st.status < 300, `start → ${st.status}`, st.body); if (st.status >= 300) process.exit(1);
const id = st.body.attemptId ?? st.body.id;
console.log('attempt', id);
ok(!JSON.stringify(st.body).includes('speechTasks'), 'the start answer does not hand the criteria to the learner');
const stored = JSON.parse(sql('exercises_db', `select speech_tasks from attempts where id='${id}'`));
ok(stored.length === 4 && stored.every((t: any) => t.criteria), 'speech tasks with criteria are in the attempt', stored);

const prompts = JSON.parse(sql('content_db', `select content->'prompts' from exercises where id='${EX}'`));
const secs = Math.max(...prompts.map((p: any) => p.minSeconds ?? 10)) + 3;
const wav = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', `sine=frequency=220:duration=${secs}`, '-c:a', 'libopus', '-f', 'webm', 'pipe:1'], { maxBuffer: 1 << 24 }).stdout;
async function upload() {
  const r = await http('POST', `${G}/api/v1/media/uploads/request`, { mimeType: 'audio/webm', sizeBytes: wav.length, entityType: 'submission_recording', entityId: id }, auth);
  if (r.status >= 300) throw new Error(`upload ${r.status} ${JSON.stringify(r.body)}`);
  await fetch(r.body.uploadUrl, { method: 'PUT', headers: { 'content-type': 'audio/webm' }, body: new Uint8Array(wav) });
  await http('POST', `${G}/api/v1/media/uploads/${r.body.assetId}/finalize`, {}, auth);
  return r.body.assetId as string;
}
const assets = await Promise.all(prompts.map(upload));
const recordings = prompts.map((p: any, i: number) => ({ itemId: p.id, assetId: assets[i], seconds: secs, takes: 1 }));
let sub: any;
for (let i = 0; i < 15; i++) { sub = await http('POST', `${base}/${id}/submit`, { submittedAnswer: { recordings }, timeSpentSeconds: 60, locale: 'nb' }, auth); if (sub.status < 300) break; await sleep(1500); }
ok(sub.status < 300 && sub.body.reviewer === 'advisory' && sub.body.advisory?.status === 'pending', `submit → ${sub.status}, advisory pending`, sub.body);
if (sub.status >= 300) process.exit(1);

const record = () => JSON.parse(sql('exercises_db', `select ai_advisory from attempts where id='${id}'`));
for (let i = 0; i < 80 && record().status === 'pending'; i++) await sleep(500);
const settled = record();
ok(settled.status === 'ready' && settled.outcome === null && settled.speech?.prompts.length === 4 && settled.speech.prompts.every((p: any) => p.status === 'unclear' && p.points === null),
  `the agent settles it: ${settled.status}, every answer unclear, no verdict and no points`, settled);
const unheard = (await http('GET', `${base}/${id}?language=nb`, undefined, auth)).body.advisory;
ok(unheard?.status === 'ready' && unheard.suggestedRating === null && !unheard.speechMarks?.length, 'the learner reads no suggestion and no task marks', unheard);
const learner = sql('exercises_db', `select user_id from attempts where id='${id}'`);
const calls = sql('ai_db', `select count(*) from ai_calls where surface='self_study_advisory' and payer_id::text='${learner}' and created_at >= '${settled.requestedAt}'::timestamp`);
ok(calls === '0', `model calls since the hand-in: ${calls}`);

const blank = '{"status":"pending","settledAt":null,"outcome":null,"score":null,"suggestedRating":null,"summary":null,"items":[],"marks":null,"speech":null,"speechMarks":[],"errorCode":null,"availableAt":null}';
const reopen = () => sql('exercises_db', `update attempts set ai_advisory = ai_advisory || '${blank}' || jsonb_build_object('requestedAt', to_char(now() at time zone 'utc','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) where id='${id}'`);
const internal = { 'x-internal-token': TOKEN };
const put = (b: unknown) => http('PUT', `${ENGINE}/internal/attempts/${id}/ai-advisory`, b, internal);
const mine = async () => (await http('GET', `${base}/${id}?language=nb`, undefined, auth)).body;

reopen();
await put({ status: 'refused', reason: 'quota_exhausted', availableAt: '2027-01-14T00:00:00Z', promptVersion: 'speech_review@fake' });
let v = await mine();
ok(v.advisory?.status === 'unavailable' && v.advisory.availableAt === '2027-01-14T00:00:00.000Z', 'spent pool: the date reaches the learner', v.advisory);

reopen();
const sj = await http('GET', `${ENGINE}/internal/attempts/${id}/ai-review-subject?capability=speech_review`, undefined, internal);
const s = sj.body.subject;
ok(sj.status === 200 && s?.prompts?.length === 4 && s.tasks.length === 4 && s.ai.on, 'subject: 4 prompts, 4 tasks, AI on', sj.body);
console.log('  criteria:', s.criteria.map((c: any) => `${c.id} «${c.name}»`).join(', '), '| mode', s.mode);
console.log('  p1:', JSON.stringify(s.prompts[0]).slice(0, 500));
const lost = s.prompts[1].itemId;
const pr = await put({
  status: 'ready', promptVersion: 'speech_review@fake', summary: 'Du ba tydelig om råd.', marks: null,
  verdict: { outcome: 'approved', decisions: [] },
  items: [{ itemId: s.prompts[0].itemId, sentenceIndex: 1, aspect: 'order', fragment: 'i går jeg prøvde', comment: 'Verbet på plass to.', suggestion: 'i går prøvde jeg' }],
  speech: {
    prompts: s.prompts.map((p: any) => p.itemId === lost ? { itemId: p.itemId, status: 'unclear', words: [] } : {
      itemId: p.itemId, status: 'reviewed', words: [{ text: 'i', agreed: true }, { text: 'gård', agreed: false, other: 'går' }],
      marks: s.criteria.map((c: any) => ({ criterionId: c.id, mark: 2, reason: 'Nesten alt.' })) }),
    speechMarks: s.tasks.map((t: any) => ({ itemKey: t.itemKey, taskKey: t.taskKey, result: 'partly', reason: 'Du forklarte, men spurte ikke.' })),
  },
});
ok(pr.status === 200, `PUT → ${pr.status}`, pr.body);
ok((await put({ status: 'failed', errorCode: 'x', promptVersion: 'speech_review@fake' })).body.code === 'ADVISORY_EXISTS', 'a second write is refused');
v = await mine(); const a = v.advisory;
ok(a?.status === 'ready' && a.suggestedRating === 'HARD' && a.speech.prompts.filter((p: any) => p.status === 'unclear').length === 1 && a.speechMarks.length === 3, 'the learner reads the review: HARD, one unclear prompt, three task marks', a);
console.log(`  ${a.speech.points} / ${a.speech.max}, criteria:`, a.speech.criteria.map((c: any) => `${c.name}${c.marked ? '' : ' (by ear)'}`).join(', '));
ok(v.key !== undefined && v.key !== null, 'the author’s example is open to the learner', Object.keys(v));
const list = await http('GET', `${G}/api/v1/attempts/mine?status=self`, undefined, auth);
const row = (list.body.items ?? []).find((r: any) => (r.attemptId ?? r.id) === id);
ok(row?.advisory?.suggestedRating === 'HARD', '«Мои работы» carry the suggestion', { status: list.status, row });
const rate = await http('POST', `${base}/${id}/self-rating`, { rating: 'HARD' }, auth);
ok(rate.status < 300, `self-rating → ${rate.status}`, rate.body);
const snap = JSON.parse(sql('exercises_db', `select rubric_snapshot from attempts where id='${id}'`));
ok(snap.mode === 'dialogue', '1.8-204: the snapshot keeps its mode after the rating’s save', snap);
console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
