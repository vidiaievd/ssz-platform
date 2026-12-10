// Whether the toneme step of a pronunciation session tells the word asked for from another word
// said in its place (plan 91, pronunciation file, phase 3, finding 1.8-151; OQ-109).
//
// ai-service `internal/toneme-checks` gives Azure the carrier with the word asked for as the
// reference text; Azure then lays that word's sounds over whatever was said, and only the word's
// accuracy (`MIN_TAKE_WORD_ACCURACY`, 20) and the count of its sounds keep another word out
// (*onkel* said on the *sykkel* side was judged once, 10.12). For every tone word of the drill
// the script says, in the frame «Nå sier jeg … igjen.»:
//   ok    — the word itself, by three voices: must be judged;
//   other — another word: drill tone words with the same ending, the pair's other word and one
//           unlike it, by two voices: must come back `unheard`.
// Each take is also transcribed by the NB-Whisper sidecar (local, free): a second hearing that
// could tell the word said. Results: `<OUT_DIR>/takes.jsonl` (resumable), `<OUT_DIR>/report.md`.
//
// Costs: one Azure Speech call per take (≈ 1 credit of the learner's `ai.practice`), one Azure TTS
// call per take (F0 tier: ≤ 20 a minute). Takes are deleted from media after the check.
//
// Usage (from infrastructure/, Node 22.6+, ffmpeg on PATH):
//   node --experimental-strip-types scripts/plan-91-toneme-other-word.mts
// Env: WORDS (targets, comma list), VOICES (Finn,Pernille,Iselin), OTHER_VOICES (Finn,Iselin),
// OUT_DIR, STUDENT_EMAIL, DEV_PASSWORD, GATEWAY, AI, CONTENT, MEDIA, WHISPER, REPORT_ONLY=1.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GATEWAY = process.env.GATEWAY ?? 'http://localhost';
const AI = process.env.AI ?? 'http://localhost:3010';
const CONTENT = process.env.CONTENT ?? 'http://localhost:3003';
const MEDIA = process.env.MEDIA ?? 'http://localhost:3004';
const WHISPER = process.env.WHISPER ?? 'http://localhost:8001/v1/transcribe?model=nb-whisper-small-verbatim&language=no';
const STUDENT_EMAIL = process.env.STUDENT_EMAIL ?? 'live-91-r1@example.test';
const PASSWORD = process.env.DEV_PASSWORD ?? '!Password1234';
const VOICES = list(process.env.VOICES, 'Finn,Pernille,Iselin').map(voiceName);
const OTHER_VOICES = list(process.env.OTHER_VOICES, 'Finn,Iselin').map(voiceName);
const ONLY = process.env.WORDS ? new Set(list(process.env.WORDS, '')) : null;
const OUT_DIR = path.resolve(process.env.OUT_DIR ?? 'plan-91-toneme-other-word');
const TTS_INTERVAL_MS = 3_100;

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.resolve(here, '../.env.dev');
const token = readEnv('INTERNAL_SERVICE_TOKEN');
const speechKey = readEnv('AZURE_SPEECH_KEY');
const internal = { 'x-internal-token': token };

function list(value: string | undefined, fallback: string): string[] {
  return (value ?? fallback).split(',').map((v) => v.trim()).filter((v) => v.length > 0);
}

function voiceName(short: string): string {
  return short.includes('-') ? short : `nb-NO-${short}Neural`;
}

const short = (voice: string) => voice.replace(/^nb-NO-|Neural$/g, '');
const frame = (word: string) => `Nå sier jeg ${word} igjen.`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function readEnv(key: string): string {
  const line = fs.readFileSync(envFile, 'utf8').split('\n').find((l) => l.startsWith(`${key}=`));
  if (!line) throw new Error(`${key} is not in ${envFile}`);
  return line.slice(key.length + 1).trim();
}

function sql(db: string, query: string): string[][] {
  const out = execFileSync(
    'docker',
    ['exec', 'infrastructure-postgres-1', 'psql', '-U', 'ssz_admin', '-d', db, '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-c', query],
    { encoding: 'utf8' },
  );
  return out.split('\n').filter((l) => l !== '').map((l) => l.split('\t'));
}

async function json(method: string, url: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // kept as text
  }
  return { status: res.status, body: parsed };
}

// --- Takes -------------------------------------------------------------------------------------

interface Take {
  id: string;
  target: string;
  referenceAssetId: string;
  said: string;
  kind: 'ok' | 'other';
  /** Why this other word: same ending, the pair's other word, or unlike. */
  why: string | null;
  voice: string;
}

async function material(): Promise<Take[]> {
  const res = await json('GET', `${CONTENT}/api/v1/internal/sound-atoms/drill?language=nb`, undefined, internal);
  if (res.status !== 200) throw new Error(`drill material → ${res.status}`);
  const atom = res.body.atoms.find((a: any) => a.family === 'tone');
  if (!atom) throw new Error('no tone drill material');
  const refOf = new Map<string, string>();
  for (const w of atom.words) refOf.set(w.word, w.reference?.assetId ?? w.assetId);
  for (const p of atom.pairs ?? []) for (const x of p) if (x.reference?.assetId) refOf.set(x.word, x.reference.assetId);
  const partner = new Map<string, string>();
  for (const p of atom.pairs ?? []) {
    partner.set(p[0].word, p[1].word);
    partner.set(p[1].word, p[0].word);
  }
  const words = [...refOf.keys()];
  const takes: Take[] = [];
  for (const [i, target] of words.entries()) {
    if (ONLY && !ONLY.has(target)) continue;
    const ref = refOf.get(target);
    if (!ref) continue;
    for (const voice of VOICES) {
      takes.push({ id: `${target}_ok_${short(voice)}`, target, referenceAssetId: ref, said: target, kind: 'ok', why: null, voice });
    }
    const others = new Map<string, string>();
    for (const w of words) if (w !== target && w.slice(-2) === target.slice(-2) && others.size < 3) others.set(w, 'ending');
    const pair = partner.get(target);
    if (pair && !others.has(pair)) others.set(pair, 'pair');
    const far = words[(i + Math.floor(words.length / 2)) % words.length]!;
    if (far !== target && !others.has(far)) others.set(far, 'unlike');
    for (const [said, why] of others) {
      for (const voice of OTHER_VOICES) {
        takes.push({ id: `${target}_as_${said}_${short(voice)}`, target, referenceAssetId: ref, said, kind: 'other', why, voice });
      }
    }
  }
  return takes;
}

// --- Speech ------------------------------------------------------------------------------------

let ttsBase: string | null = null;
let lastTts = 0;
let ttsTurn: Promise<unknown> = Promise.resolve();

function speak(text: string, voice: string): Promise<Buffer> {
  const mine = ttsTurn.then(() => speakNow(text, voice));
  ttsTurn = mine.catch(() => undefined);
  return mine;
}

async function speakNow(text: string, voice: string): Promise<Buffer> {
  ttsBase ??= sql('ai_db', `select base_url from ai_providers where code='azure-tts'`)[0]?.[0] ?? null;
  if (!ttsBase) throw new Error('no azure-tts provider row');
  const ssml = `<speak version="1.0" xml:lang="nb-NO"><voice name="${voice}">${text}</voice></speak>`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = lastTts + TTS_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastTts = Date.now();
    const res = await fetch(new URL('cognitiveservices/v1', ttsBase.endsWith('/') ? ttsBase : `${ttsBase}/`), {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': speechKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'webm-24khz-16bit-mono-opus',
        'User-Agent': 'ssz-plan91-toneme-other-word',
      },
      body: ssml,
    });
    if (res.status === 429) {
      await sleep(15_000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`Azure TTS «${text}» → ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error(`Azure TTS «${text}»: 429 six times`);
}

/** Any audio → 16 kHz mono PCM WAV for the sidecar. */
function toWav(input: Buffer): Buffer {
  const out = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1'], {
    input,
    maxBuffer: 1 << 24,
  });
  if (out.status !== 0 || !out.stdout?.length) throw new Error(`ffmpeg: ${out.stderr?.toString()}`);
  return out.stdout;
}

async function whisper(audio: Buffer): Promise<string | null> {
  try {
    const res = await fetch(WHISPER, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: new Uint8Array(toWav(audio)) });
    if (!res.ok) return null;
    return ((await res.json()) as { text?: string }).text ?? null;
  } catch {
    return null;
  }
}

async function upload(auth: string, label: string, audio: Buffer): Promise<string> {
  const headers = { authorization: `Bearer ${auth}` };
  const req = await json('POST', `${GATEWAY}/api/v1/media/uploads/request`, {
    mimeType: 'audio/webm',
    sizeBytes: audio.length,
    entityType: 'submission_recording',
    entityId: label,
  }, headers);
  if (req.status >= 300) throw new Error(`upload request → ${req.status} ${JSON.stringify(req.body)}`);
  const put = await fetch(req.body.uploadUrl, { method: 'PUT', headers: { 'content-type': 'audio/webm' }, body: new Uint8Array(audio) });
  if (!put.ok) throw new Error(`upload PUT → ${put.status}`);
  const fin = await json('POST', `${GATEWAY}/api/v1/media/uploads/${req.body.assetId}/finalize`, {}, headers);
  if (fin.status >= 300) throw new Error(`finalize → ${fin.status}`);
  return req.body.assetId;
}

async function ready(assetId: string): Promise<void> {
  for (let i = 0; i < 40; i++) {
    const res = await json('POST', `${MEDIA}/api/v1/internal/media/assets/describe`, { ids: [assetId] }, internal);
    const a = res.body?.[0];
    if (a && a.status === 'READY' && a.durationMs !== null) return;
    if (a?.status === 'FAILED') throw new Error(`media refused recording ${assetId}`);
    await sleep(1_000);
  }
  throw new Error(`recording ${assetId} never became ready`);
}

interface Heard {
  id: string;
  target: string;
  said: string;
  kind: 'ok' | 'other';
  why: string | null;
  voice: string;
  status: string;
  /** `unheard` reason, refusal or failure code. */
  reason: string | null;
  accuracy: number | null;
  verdict: string | null;
  /** NB-Whisper's transcript of the take. */
  whisper: string | null;
}

const lexical = (text: string) => text.toLowerCase().replace(/[^a-zæøå0-9 ]/g, ' ').split(/\s+/).filter(Boolean);

async function check(take: Take, userId: string, assetId: string, heardText: string | null): Promise<Heard> {
  const base = { id: take.id, target: take.target, said: take.said, kind: take.kind, why: take.why, voice: short(take.voice), whisper: heardText };
  for (let i = 0; i < 5; i++) {
    const res = await json('POST', `${AI}/api/v1/internal/toneme-checks`, {
      schoolId: null,
      userId,
      language: 'nb',
      word: take.target,
      recordingAssetId: assetId,
      referenceAssetId: take.referenceAssetId,
    }, internal);
    if (res.status !== 200) throw new Error(`toneme-checks → ${res.status} ${JSON.stringify(res.body)}`);
    const o = res.body;
    if (o.status === 'failed' && o.errorCode === 'recording_not_ready') {
      await sleep(1_500);
      continue;
    }
    return {
      ...base,
      status: o.status,
      reason: o.reason ?? o.errorCode ?? null,
      accuracy: o.accuracy ?? null,
      verdict: o.comparison?.verdict?.kind ?? null,
    };
  }
  throw new Error(`${take.id}: the recording was never ready`);
}

// --- Report ------------------------------------------------------------------------------------

/** Whether the sidecar heard the target word among the frame's words. */
const whisperHeardTarget = (h: Heard) => (h.whisper === null ? null : lexical(h.whisper).slice(0, 6).includes(h.target));

function report(heard: Heard[]): string {
  const ok = heard.filter((h) => h.kind === 'ok');
  const other = heard.filter((h) => h.kind === 'other');
  const judged = (r: Heard[]) => r.filter((h) => h.status === 'ok');
  const acc = (r: Heard[]) => r.map((h) => h.accuracy).filter((a): a is number => a !== null).sort((a, b) => a - b);
  const lines: string[] = [];
  lines.push(`# 1.8-151 · another word on the toneme step — ${new Date().toISOString().slice(0, 10)}`, '');
  lines.push(`Right takes judged: ${judged(ok).length}/${ok.length}; other words judged (wrongly): ${judged(other).length}/${other.length}.`);
  lines.push(`Azure word accuracy — right: ${acc(ok).join(' ')}`);
  lines.push(`Azure word accuracy — other: ${acc(other).join(' ')}`);
  const wOk = ok.filter((h) => whisperHeardTarget(h) === true).length;
  const wOther = other.filter((h) => whisperHeardTarget(h) === true).length;
  lines.push(`NB-Whisper hears the target — right takes: ${wOk}/${ok.length}; other words: ${wOther}/${other.length}.`, '');
  lines.push('| target | said | why | voice | outcome | accuracy | verdict | whisper |', '|---|---|---|---|---|---|---|---|');
  for (const h of heard) {
    const outcome = h.status === 'ok' ? 'judged' : `${h.status} ${h.reason ?? ''}`;
    const flag = (h.kind === 'other') === (h.status === 'ok') ? ' ⚠' : '';
    lines.push(`| ${h.target} | ${h.said} | ${h.why ?? ''} | ${h.voice} | ${outcome}${flag} | ${h.accuracy ?? '—'} | ${h.verdict ?? ''} | ${(h.whisper ?? '—').slice(0, 40)} |`);
  }
  return lines.join('\n');
}

// --- Run ---------------------------------------------------------------------------------------

function loadDone(file: string): Heard[] {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Heard);
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, 'takes.jsonl');
  const takes = await material();
  const wanted = new Set(takes.map((t) => t.id));
  const finish = () => {
    const all = loadDone(file).filter((h) => wanted.has(h.id));
    fs.writeFileSync(path.join(OUT_DIR, 'report.md'), report(all) + '\n');
    console.log(`\nreport: ${path.join(OUT_DIR, 'report.md')} (${all.length} takes)`);
  };
  if (process.env.REPORT_ONLY) return finish();
  const seen = new Set(loadDone(file).map((h) => h.id));
  const todo = takes.filter((t) => !seen.has(t.id));
  console.log(`${takes.length} takes, ${todo.length} to do`);
  if (todo.length === 0) return finish();

  const login = await json('POST', `${GATEWAY}/api/v1/auth/login`, { email: STUDENT_EMAIL, password: PASSWORD, clientType: 'web' });
  if (login.status !== 200) throw new Error(`login → ${login.status}`);
  let auth = login.body.accessToken as string;
  let authAt = Date.now();
  const userId = JSON.parse(Buffer.from(auth.split('.')[1]!, 'base64url').toString('utf8')).sub as string;
  const label = randomUUID();
  const fresh = async (): Promise<string> => {
    if (Date.now() - authAt > 10 * 60_000) {
      const again = await json('POST', `${GATEWAY}/api/v1/auth/login`, { email: STUDENT_EMAIL, password: PASSWORD, clientType: 'web' });
      if (again.status === 200) {
        auth = again.body.accessToken;
        authAt = Date.now();
      }
    }
    return auth;
  };
  const prepare = async (take: Take): Promise<{ assetId: string; heard: string | null }> => {
    const audio = await speak(frame(take.said), take.voice);
    const [assetId, heardText] = await Promise.all([upload(await fresh(), label, audio), whisper(audio)]);
    await ready(assetId);
    return { assetId, heard: heardText };
  };
  const prepared = new Map<number, Promise<{ assetId: string; heard: string | null }>>();
  const ahead = (i: number) => {
    if (i < todo.length && !prepared.has(i)) {
      const p = prepare(todo[i]!);
      p.catch(() => undefined);
      prepared.set(i, p);
    }
  };

  for (const [i, take] of todo.entries()) {
    for (let j = i; j <= i + 2; j++) ahead(j);
    const { assetId, heard: heardText } = await prepared.get(i)!;
    prepared.delete(i);
    const h = await check(take, userId, assetId, heardText);
    fs.appendFileSync(file, JSON.stringify(h) + '\n');
    console.log(`  ${String(i + 1).padStart(4)}/${todo.length} ${take.id.padEnd(30)} ${h.status} ${h.reason ?? ''} acc=${h.accuracy ?? '—'} ${h.verdict ?? ''} | ${h.whisper ?? ''}`);
    await json('POST', `${MEDIA}/api/v1/internal/media/assets/${assetId}/discard`, { ownerId: userId }, internal);
  }
  finish();
}

main().catch((err) => {
  console.error(`FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
