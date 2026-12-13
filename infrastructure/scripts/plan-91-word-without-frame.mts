// Whether a drill sound can be judged on the word said on its own, without the carrier frame
// «Nå sier jeg … igjen.» (plan 91, pronunciation file, phase 3, R1).
//
// Every drill word of the scored families (content-service `internal/sound-atoms/drill`) is said in
// two contexts — in its frame and alone — and sent to ai-service `internal/sentence-checks` with the
// family as the target (`context: 'word'`, the single-word thresholds) and `explain: false`:
//   ok      — Azure TTS of the word as written, by each of three voices: must pass;
//   ipa     — the lexicon's IPA of the word through an SSML <phoneme> (one voice): must pass — the
//             control that the IPA rendering itself is heard as the word;
//   <sub>   — the same IPA with the learner's substitute for the family's sound (kj → sj / k,
//             sj → s / sk, y → i / ʉ, ʉ → u, ø → o, æ → e, a long vowel said short): must miss.
//   pair    — vowel length only: the short word of the drill's pair said in place of the long one;
//   ee      — æ only: a real word with [eː] in place of [æː] (nær → ner, tær → ter …), read by spelling —
//             the voices do not render an IPA æ / e reliably (the IPA control of most æ words failed).
// A word «tells» the sound in a context when every right take passes and every substitute misses.
//
// Results go to `<OUT_DIR>/takes.jsonl` (one line a take; a rerun skips the takes already there)
// and the report to `<OUT_DIR>/report.md`.
//
// Costs: one Azure Speech call per take (≈ 1 credit of the learner's `ai.practice`), no model; one
// Azure TTS call per take (F0 tier: ≤ 20 a minute — the script keeps to it). Takes are deleted from
// media after the check.
//
// Usage (from infrastructure/, Node 22.6+, ffmpeg on PATH):
//   node --experimental-strip-types scripts/plan-91-word-without-frame.mts
// Env: FAMILIES (kj,sj,y,uu,oe,ae,vowel_length), WORDS (comma list), CONTEXTS (frame,alone),
// EXTRA (candidate words outside the drill, `family:word` comma list — e.g. ae:bær),
// VOICES (right takes; Finn,Pernille,Iselin), SUB_VOICES (substitutes; Finn,Iselin), OUT_DIR,
// STUDENT_EMAIL (a learner whose own plan pays — schoolId null), SCHOOL_ID (pay from a school
// instead), GATEWAY, AI, CONTENT, MEDIA, DEV_PASSWORD, REPORT_ONLY=1 (rebuild the report).
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GATEWAY = process.env.GATEWAY ?? 'http://localhost';
const AI = process.env.AI ?? 'http://localhost:3010';
const CONTENT = process.env.CONTENT ?? 'http://localhost:3003';
const MEDIA = process.env.MEDIA ?? 'http://localhost:3004';
const STUDENT_EMAIL = process.env.STUDENT_EMAIL ?? 'live-91-r1@example.test';
const PASSWORD = process.env.DEV_PASSWORD ?? '!Password1234';
const SCHOOL_ID = process.env.SCHOOL_ID || null;
const FAMILIES = list(process.env.FAMILIES, 'kj,sj,y,uu,oe,ae,vowel_length');
const CONTEXTS = list(process.env.CONTEXTS, 'frame,alone') as Context[];
const VOICES = list(process.env.VOICES, 'Finn,Pernille,Iselin').map(voiceName);
const SUB_VOICES = list(process.env.SUB_VOICES, 'Finn,Iselin').map(voiceName);
const ONLY = process.env.WORDS ? new Set(list(process.env.WORDS, '')) : null;
const EXTRA = list(process.env.EXTRA, '').map((item) => item.split(':') as [string, string]);
const OUT_DIR = path.resolve(process.env.OUT_DIR ?? 'plan-91-r1');
/** Azure TTS on the F0 tier answers more than 20 requests a minute with 429. */
const TTS_INTERVAL_MS = 3_100;

type Context = 'frame' | 'alone';

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.resolve(here, '../.env.dev');
const token = readEnv('INTERNAL_SERVICE_TOKEN');
const speechKey = readEnv('AZURE_SPEECH_KEY');
const redisPassword = readEnv('REDIS_PASSWORD');
const internal = { 'x-internal-token': token };

function list(value: string | undefined, fallback: string): string[] {
  return (value ?? fallback).split(',').map((v) => v.trim()).filter((v) => v.length > 0);
}

function voiceName(short: string): string {
  return short.includes('-') ? short : `nb-NO-${short}Neural`;
}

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

// --- Lexicon and substitutes -------------------------------------------------------------------

/** The lexicon's IPA of a word (common words before names), as Azure's SSML <phoneme> reads it. */
function lexiconIpa(words: string[]): Map<string, string> {
  const quoted = words.map((w) => `'${w.replace(/'/g, "''")}'`).join(',');
  const rows = sql(
    'ai_db',
    `select wordform, ipa, count(*) from pronunciation_lexicon where language = 'nb' and wordform = any(array[${quoted}])
     and pos not like 'PM%' group by wordform, ipa order by wordform, count(*) desc, ipa`,
  );
  const out = new Map<string, string>();
  for (const [word, ipa] of rows) if (!out.has(word!)) out.set(word!, toSsmlIpa(ipa!));
  return out;
}

/**
 * NB Uttale's IPA → what Azure's nb-NO voice reads: both stress marks (tone 1 `'`, tone 2 `"`) as
 * the primary stress, the long close i as `iː` (NB Uttale writes `ɪː`).
 */
function toSsmlIpa(ipa: string): string {
  return ipa.replace(/['"]/g, 'ˈ').replace(/ɪː/g, 'iː');
}

/** Long vowel → its short partner (the length pairs of `nb-sounds.data.ts`). */
const SHORTER: Record<string, string> = { 'ɑː': 'ɑ', 'eː': 'ɛ', 'iː': 'ɪ', 'uː': 'ʊ', 'oː': 'ɔ', 'ʉː': 'ʉ', 'yː': 'ʏ', 'øː': 'œ', 'æː': 'æ' };

/**
 * The learner's substitutes per family: a name and the IPA rewrite (`rewrite`), or the spelling the
 * TTS reads (`spell`) where its IPA is not heard as written; null = not applicable. The pilot
 * (10.12) showed Azure's nb-NO voices do not say an IPA `y` as [y] — the right word in IPA scored
 * 20–40 — so y is spelt, as in plan 86 step 14.3.
 */
const SUBSTITUTES: Record<string, Array<{ variant: string; rewrite?: (ipa: string, word: string) => string | null; spell?: (word: string) => string | null }>> = {
  kj: [
    { variant: 'sj', rewrite: (ipa) => swap(ipa, /ç/g, 'ʃ') },
    { variant: 'k', rewrite: (ipa) => swap(ipa, /ç/g, 'k') },
  ],
  // skj / sk + front vowel said as written («sk»); sj, -sjon said as a plain s.
  sj: [{ variant: 'sk|s', rewrite: (ipa, word) => swap(ipa, /ʃ/g, /^sk/i.test(word) ? 'sk' : 's') }],
  y: [
    { variant: 'i', spell: (word) => swap(word, /y/g, 'i') },
    { variant: 'u', spell: (word) => swap(word, /y/g, 'u') },
  ],
  uu: [{ variant: 'u', rewrite: (ipa) => swap(ipa, /ʉː/g, 'uː', /ʉ/g, 'ʊ') }],
  oe: [{ variant: 'o', rewrite: (ipa) => swap(ipa, /øː/g, 'oː', /[øœ]/g, 'ɔ') }],
  ae: [
    { variant: 'e', rewrite: (ipa) => swap(ipa, /æː/g, 'eː', /æ/g, 'ɛ') },
    // Real words of the lexicon with [eː] where the word has [æː]: the TTS says them as written.
    { variant: 'ee', spell: (word) => AE_TO_E[word] ?? null },
  ],
  vowel_length: [{ variant: 'short', rewrite: (ipa) => shortenFirstLong(ipa) }],
};

/** æ word → the real word with [eː] in its place (NB Uttale: ner, bere, ver, ter, trer, ber, ler, ser). */
const AE_TO_E: Record<string, string> = {
  nær: 'ner', bære: 'bere', vær: 'ver', tær: 'ter', trær: 'trer', bær: 'ber', lær: 'ler', sær: 'ser',
};

/** Replacements in order (pattern, by, pattern, by …); null when none of them changed anything. */
function swap(ipa: string, ...steps: Array<RegExp | string>): string | null {
  let out = ipa;
  for (let i = 0; i + 1 < steps.length; i += 2) out = out.replace(steps[i] as RegExp, steps[i + 1] as string);
  return out === ipa ? null : out;
}

function shortenFirstLong(ipa: string): string | null {
  const m = /([ɑeiuoʉyøæ])ː/.exec(ipa);
  if (!m) return null;
  const short = SHORTER[m[0]] ?? m[1]!;
  return ipa.slice(0, m.index) + short + ipa.slice(m.index + m[0].length);
}

// --- Takes -------------------------------------------------------------------------------------

interface Take {
  id: string;
  family: string;
  atomId: string;
  word: string;
  context: Context;
  variant: string;
  voice: string;
  /** What the TTS reads inside the SSML <voice>; the reference text sent to Azure is the right word's sentence. */
  ssml: string;
  sentence: string;
  shouldPass: boolean;
}

const sentenceOf = (word: string, context: Context) => (context === 'frame' ? `Nå sier jeg ${word} igjen.` : word);
const spoken = (inner: string, context: Context) => (context === 'frame' ? `Nå sier jeg ${inner} igjen.` : inner);
const phoneme = (ipa: string, word: string) => `<phoneme alphabet="ipa" ph="${ipa}">${word}</phoneme>`;
const short = (voice: string) => voice.replace(/^nb-NO-|Neural$/g, '');

async function material(): Promise<Take[]> {
  const res = await json('GET', `${CONTENT}/api/v1/internal/sound-atoms/drill?language=nb`, undefined, internal);
  if (res.status !== 200) throw new Error(`drill material → ${res.status}`);
  const atoms = FAMILIES.map((family) => {
    const atom = res.body.atoms.find((a: any) => a.family === family);
    if (!atom) throw new Error(`no drill material for family ${family}`);
    return atom;
  });
  for (const atom of atoms) {
    for (const [family, word] of EXTRA) {
      if (family === atom.family && !atom.words.some((w: any) => w.word === word)) atom.words.push({ word });
    }
  }
  const words = [...new Set(atoms.flatMap((a: any) => a.words.map((w: any) => w.word as string)))];
  const ipa = lexiconIpa(words);
  const takes: Take[] = [];
  for (const atom of atoms) {
    const pairOf = new Map<string, string>((atom.pairs ?? []).map((p: any) => [p[0].word, p[1].word]));
    for (const w of atom.words) {
      const word: string = w.word;
      if (ONLY && !ONLY.has(word)) continue;
      const key = `${atom.family}_${word.toLowerCase().replace(/[^a-zæøå]/g, '')}`;
      const wordIpa = ipa.get(word) ?? null;
      for (const context of CONTEXTS) {
        const base = { family: atom.family, atomId: atom.atomId, word, context, sentence: sentenceOf(word, context) };
        for (const voice of VOICES) {
          takes.push({ ...base, id: `${key}_${context}_ok_${short(voice)}`, variant: 'ok', voice, ssml: spoken(word, context), shouldPass: true });
        }
        if (!wordIpa) continue;
        takes.push({
          ...base,
          id: `${key}_${context}_ipa_${short(VOICES[0]!)}`,
          variant: 'ipa',
          voice: VOICES[0]!,
          ssml: spoken(phoneme(wordIpa, word), context),
          shouldPass: true,
        });
        for (const sub of SUBSTITUTES[atom.family] ?? []) {
          const said = sub.spell ? sub.spell(word) : sub.rewrite ? sub.rewrite(wordIpa, word) : null;
          if (!said) continue;
          for (const voice of SUB_VOICES) {
            takes.push({
              ...base,
              id: `${key}_${context}_${sub.variant.replace('|', '')}_${short(voice)}`,
              variant: sub.variant,
              voice,
              ssml: spoken(sub.spell ? said : phoneme(said, word), context),
              shouldPass: false,
            });
          }
        }
        const pair = pairOf.get(word);
        if (pair) {
          for (const voice of SUB_VOICES) {
            takes.push({ ...base, id: `${key}_${context}_pair_${short(voice)}`, variant: 'pair', voice, ssml: spoken(pair, context), shouldPass: false });
          }
        }
      }
    }
  }
  return takes;
}

// --- Speech ------------------------------------------------------------------------------------

let ttsBase: string | null = null;
let lastTts = 0;
/** One TTS request at a time, ≥ TTS_INTERVAL_MS apart, whoever asks. */
let ttsTurn: Promise<unknown> = Promise.resolve();

function speak(take: Take): Promise<Buffer> {
  const mine = ttsTurn.then(() => speakNow(take));
  ttsTurn = mine.catch(() => undefined);
  return mine;
}

async function speakNow(take: Take): Promise<Buffer> {
  ttsBase ??= sql('ai_db', `select base_url from ai_providers where code='azure-tts'`)[0]?.[0] ?? null;
  if (!ttsBase) throw new Error('no azure-tts provider row');
  const ssml =
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="nb-NO">` +
    `<voice name="${take.voice}">${take.ssml}</voice></speak>`;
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
        'User-Agent': 'ssz-plan91-r1',
      },
      body: ssml,
    });
    if (res.status === 429) {
      console.warn(`  TTS 429 (${take.id}), waiting ${15 * (attempt + 1)} s`);
      await sleep(15_000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`Azure TTS ${take.id} → ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error(`Azure TTS ${take.id}: 429 six times`);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Clears the learner's tries of one sentence (ai-service: 10 a sentence a UTC day). Dev only. */
function freeTries(userId: string, sentence: string): void {
  const hash = createHash('sha1').update(sentence.trim().toLowerCase()).digest('hex').slice(0, 16);
  execFileSync('docker', ['exec', 'infrastructure-redis-1', 'redis-cli', '-a', redisPassword, '--no-auth-warning', '-n', '6',
    'del', `ai:sentence:rl:${userId}:${hash}`]);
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

/** Waits until media has measured the recording: a check of one still processing costs a try. */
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
  family: string;
  word: string;
  context: Context;
  variant: string;
  voice: string;
  shouldPass: boolean;
  status: string;
  measured: boolean;
  passed: boolean | null;
  accuracy: number | null;
  threshold: number | null;
  key: string | null;
  reason: string | null;
  /** The target word as Azure scored it: its accuracy and sounds (symbol:accuracy). */
  wordAccuracy: number | null;
  sounds: string | null;
}

async function check(take: Take, userId: string, assetId: string): Promise<Heard> {
  const base = { id: take.id, family: take.family, word: take.word, context: take.context, variant: take.variant, voice: short(take.voice), shouldPass: take.shouldPass };
  for (let i = 0; i < 5; i++) {
    freeTries(userId, take.sentence);
    const res = await json('POST', `${AI}/api/v1/internal/sentence-checks`, {
      schoolId: SCHOOL_ID,
      userId,
      language: 'nb',
      explanationLanguage: 'en',
      sentence: take.sentence,
      recordingAssetId: assetId,
      target: { atomId: take.atomId, words: [take.word], context: 'word', explained: [] },
      explain: false,
    }, internal);
    if (res.status !== 200) throw new Error(`sentence-checks → ${res.status} ${JSON.stringify(res.body)}`);
    const o = res.body;
    if (o.status === 'failed' && o.errorCode === 'recording_not_ready') {
      await sleep(1_500);
      continue;
    }
    if (o.status !== 'ok') {
      return { ...base, status: o.status, measured: false, passed: null, accuracy: null, threshold: null, key: null, reason: o.reason ?? o.errorCode, wordAccuracy: null, sounds: null };
    }
    const t = o.target;
    const w = (o.feedback?.words ?? []).find((x: any) => x.text?.toLowerCase().replace(/[^a-zæøå]/g, '') === take.word.toLowerCase());
    return {
      ...base,
      status: 'ok',
      measured: !!t?.measured,
      passed: t?.measured ? t.passed : null,
      accuracy: t?.weakest?.accuracy ?? null,
      threshold: t?.weakest?.threshold ?? null,
      key: t?.weakest?.key ?? null,
      reason: t?.measured ? null : (t?.reason ?? 'no_target'),
      wordAccuracy: w?.accuracy ?? null,
      sounds: w?.phonemes ? w.phonemes.map((p: any) => `${p.symbol || '?'}:${Math.round(p.accuracy ?? 0)}`).join(' ') : null,
    };
  }
  throw new Error(`${take.id}: the recording was never ready`);
}

// --- Report ------------------------------------------------------------------------------------

function cell(h: Heard | undefined): string {
  if (!h) return '·';
  if (h.status !== 'ok' || !h.measured) return `— ${h.reason}`;
  const mark = h.passed ? '✓' : '✗';
  const wrong = h.passed === h.shouldPass ? '' : '⚠';
  return `${mark}${Math.round(h.accuracy ?? 0)}${wrong}`;
}

/** Right takes pass and substitutes miss, every take measured. */
function tells(rows: Heard[]): boolean {
  return rows.length > 0 && rows.every((h) => h.measured && h.passed === h.shouldPass);
}

function report(heard: Heard[]): string {
  const lines: string[] = [];
  lines.push(`# R1 · word without the frame — ${new Date().toISOString().slice(0, 10)}`, '');
  lines.push('Cell: ✓ pass / ✗ miss and the family\'s weakest score in the word; ⚠ the wrong verdict (a right take missed, a');
  lines.push('substitute passed); — not measured (reason). Thresholds — `word` context (`nb-sounds.data.ts`).', '');
  lines.push('| family | context | words | tell | right takes pass | substitutes miss | not measured | min right | max substitute |');
  lines.push('|---|---|---|---|---|---|---|---|---|');
  for (const family of FAMILIES) {
    for (const context of CONTEXTS) {
      const rows = heard.filter((h) => h.family === family && h.context === context);
      if (rows.length === 0) continue;
      const words = [...new Set(rows.map((h) => h.word))];
      const telling = words.filter((w) => tells(rows.filter((h) => h.word === w))).length;
      const right = rows.filter((h) => h.shouldPass);
      const subs = rows.filter((h) => !h.shouldPass);
      const measured = (r: Heard[]) => r.filter((h) => h.measured);
      const scores = (r: Heard[]) => measured(r).map((h) => h.accuracy ?? 0);
      const minRight = scores(right).length ? Math.min(...scores(right)) : null;
      const maxSub = scores(subs).length ? Math.max(...scores(subs)) : null;
      lines.push(
        `| ${family} | ${context} | ${words.length} | ${telling} | ${measured(right).filter((h) => h.passed).length}/${right.length}` +
          ` | ${measured(subs).filter((h) => !h.passed).length}/${subs.length} | ${rows.filter((h) => !h.measured).length}` +
          ` | ${minRight === null ? '—' : Math.round(minRight)} | ${maxSub === null ? '—' : Math.round(maxSub)} |`,
      );
    }
  }
  for (const family of FAMILIES) {
    const rows = heard.filter((h) => h.family === family);
    if (rows.length === 0) continue;
    const threshold = rows.find((h) => h.threshold !== null)?.threshold;
    const columns = [...new Set(rows.map((h) => `${h.variant} ${h.voice}`))];
    lines.push('', `## ${family} (threshold in a word: ${threshold ?? '?'})`, '');
    lines.push(`| word | context | ${columns.join(' | ')} | tells? |`, `|---|---|${columns.map(() => '---').join('|')}|---|`);
    for (const word of [...new Set(rows.map((h) => h.word))]) {
      for (const context of CONTEXTS) {
        const these = rows.filter((h) => h.word === word && h.context === context);
        if (these.length === 0) continue;
        const by = new Map(these.map((h) => [`${h.variant} ${h.voice}`, h]));
        lines.push(`| ${word} | ${context} | ${columns.map((c) => cell(by.get(c))).join(' | ')} | ${tells(these) ? 'yes' : 'no'} |`);
      }
    }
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
  const done = loadDone(file);
  const takes = await material();
  const wanted = new Set(takes.map((t) => t.id));
  const finish = () => {
    const all = loadDone(file).filter((h) => wanted.has(h.id));
    fs.writeFileSync(path.join(OUT_DIR, 'report.md'), report(all) + '\n');
    console.log(`\nreport: ${path.join(OUT_DIR, 'report.md')} (${all.length} takes)`);
  };
  if (process.env.REPORT_ONLY) return finish();

  const seen = new Set(done.map((h) => h.id));
  const todo = takes.filter((t) => !seen.has(t.id));
  console.log(`${takes.length} takes (${FAMILIES.join(', ')}), ${todo.length} to do`);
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
  // Synthesis, upload and media's processing of the next takes run while one is checked: Azure's
  // speech (F0 tier) answers a second request at once with 429, so the checks stay one at a time.
  const prepare = async (take: Take): Promise<string> => {
    const audio = await speak(take);
    const assetId = await upload(await fresh(), label, audio);
    await ready(assetId);
    return assetId;
  };
  const AHEAD = 2;
  const prepared = new Map<number, Promise<string>>();
  const ahead = (i: number) => {
    if (i < todo.length && !prepared.has(i)) {
      const p = prepare(todo[i]!);
      p.catch(() => undefined);
      prepared.set(i, p);
    }
  };

  let n = 0;
  for (const [i, take] of todo.entries()) {
    for (let j = i; j <= i + AHEAD; j++) ahead(j);
    const assetId = await prepared.get(i)!;
    prepared.delete(i);
    const h = await check(take, userId, assetId);
    fs.appendFileSync(file, JSON.stringify(h) + '\n');
    n++;
    console.log(`  ${String(n).padStart(4)}/${todo.length} ${take.id.padEnd(40)} ${cell(h).padEnd(16)} ${h.key && !h.passed ? h.key : ''} ${h.sounds ?? ''}`);
    await json('POST', `${MEDIA}/api/v1/internal/media/assets/${assetId}/discard`, { ownerId: userId }, internal);
  }
  finish();
}

main().catch((err) => {
  console.error(`FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
