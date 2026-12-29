// A dictionary word said on its card (plan 106, К3) against the dev stack: access → refusals → a take → its reference.
//
// Free: the take is a generated tone, in which ai-service finds no voice and asks nobody. With PAID=1 the word's own
// reference clip is sent as a take: one Azure call of about a second, no explanation.
//
// Usage: node --experimental-strip-types infrastructure/scripts/plan-106-word-check-live.mts
// Env: EMAIL — a learner whose payer has credits for «Проверить». Needs ffmpeg.
import { execFileSync, spawnSync } from 'node:child_process';
const G = 'http://localhost/api/v1';
const sql = (db: string, q: string) => execFileSync('docker', ['exec', 'infrastructure-postgres-1', 'psql', '-U', 'ssz_admin', '-d', db, '-At', '-F', '|', '-c', q], { encoding: 'utf8' }).trim();
let bad = 0;
const ok = (c: boolean, m: string, d?: unknown) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) { bad++; console.log(JSON.stringify(d, null, 1)?.slice(0, 1500)); } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let auth: Record<string, string> = {};
async function http(method: string, path: string, body?: unknown) {
  const r = await fetch(`${G}${path}`, { method, headers: { 'content-type': 'application/json', ...auth }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let b: any = t; try { b = JSON.parse(t); } catch {}
  return { status: r.status, body: b, code: b?.code ?? b?.message?.code ?? b?.error?.code };
}
ok((await http('GET', '/word-checks/access')).status === 401, 'no token → 401');
const login = await http('POST', '/auth/login', { email: process.env.EMAIL ?? 'live-91-w8@example.test', password: '!Password1234' });
if (login.status !== 200) throw new Error(`login ${login.status}`);
auth = { authorization: `Bearer ${login.body.accessToken}` };
const me = JSON.parse(Buffer.from(login.body.accessToken.split('.')[1], 'base64url').toString()).sub as string;

const access = await http('GET', '/word-checks/access');
ok(access.status === 200 && access.body.available === true && access.body.languages.includes('nb'), 'the microphone may be offered', access);

const live = `i.deleted_at is null and l.deleted_at is null and l.target_language='nb'`;
const from = 'vocabulary_items i join vocabulary_lists l on l.id=i.vocabulary_list_id';
const pick = (where: string) => sql('content_db', `select i.id, i.word from ${from} where ${live} and ${where} order by i.id limit 1`).split('|');
const [one, oneWord] = pick(`l.visibility='public' and i.word ~ '^[a-zæøå]{5,9}$'`);
const [many, manyWord] = pick(`l.visibility='public' and i.word ~ '^[a-zæøå]{3,} [a-zæøå]{2,}$'`);
const [foreign] = pick(`i.vocabulary_list_id in (select vocabulary_list_id from personal_vocabulary_lists where user_id<>'${me}') and not exists (select 1 from personal_vocabulary_entries e where e.vocabulary_item_id=i.id and e.user_id='${me}')`);
console.log(`  word «${oneWord}», expression «${manyWord}», somebody else's ${foreign ? 'found' : 'none on this stand'}`);

const takes: string[] = [];
async function take(itemId: string, bytes: Buffer, mimeType: string) {
  const r = await http('POST', '/media/uploads/request', { mimeType, sizeBytes: bytes.length, entityType: 'submission_recording', entityId: itemId });
  if (r.status >= 300) throw new Error(`upload ${r.status} ${JSON.stringify(r.body)}`);
  await fetch(r.body.uploadUrl, { method: 'PUT', headers: { 'content-type': mimeType }, body: new Uint8Array(bytes) });
  await http('POST', `/media/uploads/${r.body.assetId}/finalize`, {});
  takes.push(r.body.assetId); return r.body.assetId as string;
}
/** Sends the take, again while media is still converting it. */
async function check(itemId: string, recordingAssetId: string, word?: string) {
  let kept = 0;
  for (;;) {
    const r = await http('POST', '/word-checks', { vocabularyItemId: itemId, recordingAssetId, word });
    if (r.body.errorCode !== 'recording_not_ready' || kept > 30) return r;
    kept++; await sleep(700);
  }
}
const gone = (id: string) => { const s = sql('media_db', `select status from media_assets where id='${id}'`); return s === '' || s === 'DELETED' || s === 'deleted'; };
const callsSince = (t: string) => sql('ai_db', `select capability, surface, coalesce(audio_ms::text,''), coalesce(credits::text,''), outcome from ai_calls where actor_user_id='${me}' and created_at >= '${t}'::timestamp order by created_at`);
const now = () => sql('ai_db', `select (now() at time zone 'utc')::text`);
const tone = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=2', '-c:a', 'libopus', '-f', 'webm', 'pipe:1'], { maxBuffer: 1 << 24 }).stdout;

const start = now();
if (foreign) {
  const t = await take(foreign, tone, 'audio/webm'); const r = await check(foreign, t);
  ok(r.status === 404 && r.code === 'WORD_NOT_FOUND', `somebody else's personal word → ${r.status}`, r); ok(gone(t), '  and the take is deleted');
  ok((await http('GET', `/word-checks/items/${foreign}/reference`)).status === 404, '  nor is its reference given');
}
{ const t = await take(many!, tone, 'audio/webm');
  const wrong = await check(one!, t); ok(wrong.code === 'RECORDING_NOT_FOUND' && !gone(t), 'a take made for another word is refused and left alone', wrong);
  const r = await check(many!, t, 'hest'); ok(r.status === 422 && r.code === 'WORD_NOT_IN_ENTRY' && gone(t), 'a word that is not of the expression → 422, the take is deleted', r);
  const again = await check(many!, t); ok(again.code === 'RECORDING_NOT_FOUND', 'a deleted take cannot be sent again', again); }
{ const t = await take(one!, tone, 'audio/webm'); const r = await check(one!, t);
  ok(r.status === 200 && r.body.status === 'failed' && r.body.errorCode === 'recording_inaudible' && r.body.text === oneWord, 'a tone stands no louder than its own noise: inaudible', r); ok(gone(t), '  and the take is deleted'); }
ok(callsSince(start) === '', 'nobody was asked and nothing was billed', callsSince(start));

const whole = await http('GET', `/word-checks/items/${many}/reference`);
ok(whole.status === 200 && whole.body.status === 'none' && whole.body.reason === 'not_a_word', 'a whole expression has no reference', whole);
const ref = await http('GET', `/word-checks/items/${one}/reference`);
ok(ref.status === 200 && ref.body.status === 'ok' && ref.body.sounds?.length > 0, `the reference of «${oneWord}»: ${ref.body.status} ${ref.body.reason ?? ''}`, ref);

if (process.env.PAID === '1' && ref.body.status === 'ok') {
  const wav = Buffer.from(await (await fetch(ref.body.clipUrl)).arrayBuffer());
  const webm = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-af', 'apad=pad_dur=0.6', '-c:a', 'libopus', '-f', 'webm', 'pipe:1'], { input: wav, maxBuffer: 1 << 24 }).stdout;
  const since = now(); const t = await take(one!, webm, 'audio/webm'); const r = await check(one!, t);
  const w = r.body.feedback?.words ?? r.body.feedback?.passages?.[0]?.words;
  ok(r.body.status === 'ok', 'the reference, sent as a take, is heard', r); ok(gone(t), '  and the take is deleted');
  console.log('  feedback keys:', Object.keys(r.body.feedback ?? {}).join(', '), JSON.stringify(w ?? r.body.feedback)?.slice(0, 500));
  console.log('  envelope frames:', r.body.envelope?.levels?.length);
  await sleep(500); const calls = callsSince(since); console.log(`  ledger: ${calls}`);
  ok(calls.split('\n').length === 1 && calls.includes('|word_check|'), 'one call, on its own surface, no explanation', calls);
}
// A deletion that came during conversion must outlive it (media-service, `updateLive`).
await sleep(3000);
ok(takes.every(gone), `all ${takes.length} takes are still gone once their conversion has ended`, takes.filter((t) => !gone(t)));
console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
