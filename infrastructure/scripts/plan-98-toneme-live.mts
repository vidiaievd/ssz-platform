// Plan 98, phase 7 (pilot): runs a native speaker's takes from Bidrag (R1 «Nå sier jeg … igjen.») through ai-service
// `internal/toneme-checks` and prints the verdict. Usage (from infrastructure/, Node 22.6+, ffmpeg):
//   node --experimental-strip-types scripts/plan-98-toneme-live.mts <bonner.wav>=bønner <bonder.wav>=bønder …
// Each argument: <take.wav>=<word as written>. Env: STUDENT_EMAIL, DEV_PASSWORD, GATEWAY, AI, CONTENT, MEDIA.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const GATEWAY = process.env.GATEWAY ?? 'http://localhost';
const AI = process.env.AI ?? 'http://localhost:3010';
const CONTENT = process.env.CONTENT ?? 'http://localhost:3003';
const MEDIA = process.env.MEDIA ?? 'http://localhost:3004';
const EMAIL = process.env.STUDENT_EMAIL ?? 'live-91-r1@example.test';
const PASSWORD = process.env.DEV_PASSWORD ?? '!Password1234';
const here = path.dirname(fileURLToPath(import.meta.url));
const envLine = fs.readFileSync(path.resolve(here, '../.env.dev'), 'utf8').split('\n').find((l) => l.startsWith('INTERNAL_SERVICE_TOKEN='))!;
const internal = { 'x-internal-token': envLine.slice('INTERNAL_SERVICE_TOKEN='.length).trim() };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function json(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await res.text(); let b: any = t; try { b = t ? JSON.parse(t) : null; } catch { /* text */ }
  return { status: res.status, body: b };
}

const drill = await json('GET', `${CONTENT}/api/v1/internal/sound-atoms/drill?language=nb`, undefined, internal);
const atom = drill.body.atoms.find((a: any) => a.family === 'tone');
const refOf = new Map<string, string>();
for (const w of atom.words) refOf.set(w.word, w.reference?.assetId ?? w.assetId);
for (const p of atom.pairs ?? []) for (const x of p) if (x.reference?.assetId) refOf.set(x.word, x.reference.assetId);
console.log('reference words:', [...refOf.keys()].join(' '));

const login = await json('POST', `${GATEWAY}/api/v1/auth/login`, { email: EMAIL, password: PASSWORD, clientType: 'web' });
if (login.status !== 200) throw new Error(`login → ${login.status}`);
const auth = login.body.accessToken as string;
const userId = JSON.parse(Buffer.from(auth.split('.')[1]!, 'base64url').toString('utf8')).sub as string;

for (const arg of process.argv.slice(2)) {
  const [file, word] = arg.split('=') as [string, string];
  const ref = refOf.get(word);
  if (!ref) { console.log(`${word}: no reference clip in the drill`); continue; }
  const webm = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-ac', '1', '-ar', '24000', '-c:a', 'libopus', '-f', 'webm', 'pipe:1'], { maxBuffer: 1 << 26 }).stdout;
  const headers = { authorization: `Bearer ${auth}` };
  const req = await json('POST', `${GATEWAY}/api/v1/media/uploads/request`, { mimeType: 'audio/webm', sizeBytes: webm.length, entityType: 'submission_recording', entityId: randomUUID() }, headers);
  if (req.status >= 300) throw new Error(`request → ${req.status} ${JSON.stringify(req.body)}`);
  await fetch(req.body.uploadUrl, { method: 'PUT', headers: { 'content-type': 'audio/webm' }, body: new Uint8Array(webm) });
  await json('POST', `${GATEWAY}/api/v1/media/uploads/${req.body.assetId}/finalize`, {}, headers);
  for (let i = 0; i < 40; i++) {
    const d = await json('POST', `${MEDIA}/api/v1/internal/media/assets/describe`, { ids: [req.body.assetId] }, internal);
    if (d.body?.[0]?.status === 'READY' && d.body[0].durationMs !== null) break;
    await sleep(1000);
  }
  const r = await json('POST', `${AI}/api/v1/internal/toneme-checks`, { schoolId: null, userId, language: 'nb', word, recordingAssetId: req.body.assetId, referenceAssetId: ref }, internal);
  const o = r.body;
  console.log(`\n${word} (${file}) → HTTP ${r.status}, status ${o.status}${o.reason ? ' / ' + o.reason : ''}${o.errorCode ? ' / ' + o.errorCode : ''}`);
  console.log(JSON.stringify({ accuracy: o.accuracy, tone: o.comparison?.tone, learner: o.comparison?.learner, referenceScore: o.comparison?.referenceScore, gap: o.comparison?.gap, verdict: o.comparison?.verdict, frameRange: o.comparison?.frameRange, syllables: o.syllables }, null, 1));
  await json('POST', `${MEDIA}/api/v1/internal/media/assets/${req.body.assetId}/discard`, { ownerId: userId }, internal);
}
