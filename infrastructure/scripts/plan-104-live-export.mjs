// Plan 104, session З: pulls the live recordings of the labelled set from the dev stack, transcribes
// them with the local Whisper (free, no model of ai-service is asked) and writes one file in which
// the speaker corrects the words. Run it as often as you like: corrections already made are kept.
//
//   node infrastructure/scripts/plan-104-live-export.mjs --as <email>=<name> [--as …]
//     [--since 2026-12-25] [--out ../plan-104-live]
//
// The folder lies outside the repository: recordings and transcripts never go into git. It holds
//   transcripts.md  the file to correct; tick «[x]» on each block once its words are right
//   passes.json     which hand-in is which pass of the cards; edit a number (0 = leave out) and rerun
//   texts.json      the ticked transcripts, for N2
//   L001.wav …      the recordings
//
// Needs the dev stack and the recognizer (`docker compose … up -d whisper`).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const values = (flag) => args.flatMap((a, i) => (a === flag && args[i + 1] ? [args[i + 1]] : []));
const speakers = values('--as').map((v) => {
  const [email, name] = v.split('=');
  return { email: email.toLowerCase(), name: name || email };
});
if (speakers.length === 0) {
  console.error('Usage: node infrastructure/scripts/plan-104-live-export.mjs --as <email>=<name> [--as …] [--since YYYY-MM-DD] [--out dir]');
  process.exit(1);
}
const since = values('--since')[0] ?? '2026-12-25';
if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error(`--since wants YYYY-MM-DD, got ${since}`);
const out = path.resolve(values('--out')[0] ?? path.join(repo, '..', 'plan-104-live'));
if (out === repo || out.startsWith(repo + path.sep)) throw new Error('--out must lie outside the repository');
fs.mkdirSync(out, { recursive: true });

const env = fs.readFileSync(path.join(repo, 'infrastructure/.env.dev'), 'utf8');
const TOKEN = env.match(/^INTERNAL_SERVICE_TOKEN=(.*)$/m)[1].trim();
const sql = (db, query) =>
  execFileSync('docker', ['exec', 'infrastructure-postgres-1', 'psql', '-U', 'ssz_admin', '-d', db, '-At', '-c', query], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  }).trim();
const rows = (db, query) => JSON.parse(sql(db, `select coalesce(json_agg(t), '[]') from (${query}) t`));
const quote = (s) => `'${String(s).replaceAll("'", "''")}'`;
const internal = { 'x-internal-token': TOKEN };

const set = path.join(repo, 'infrastructure/eval/plan-104-set');
const cards = JSON.parse(fs.readFileSync(path.join(set, 'live.json'), 'utf8'));
// Texts the speaker reads out: the words are known, only slips of the tongue are left to correct.
const scripts = JSON.parse(fs.readFileSync(path.join(set, 'intended/scripts.json'), 'utf8'));
const exerciseData = Object.values(
  JSON.parse(fs.readFileSync(path.join(repo, 'services/content-service/prisma/data/norsk-it/exercises.json'), 'utf8')),
).flat();

// ── Speakers ────────────────────────────────────────────────────────────────
const users = rows(
  'auth_db',
  `select id::text, lower(email) as email from users where lower(email) in (${speakers.map((s) => quote(s.email)).join(',')})`,
);
for (const speaker of speakers) {
  const user = users.find((u) => u.email === speaker.email);
  if (!user) throw new Error(`No account ${speaker.email}`);
  speaker.userId = user.id;
  const response = await fetch(`http://localhost:3011/api/v1/internal/entitlements?type=user&id=${user.id}`, { headers: internal });
  const body = response.ok ? await response.json() : null;
  const features = body?.features ?? body?.entitlements ?? [];
  const list = Array.isArray(features) ? features : Object.entries(features).map(([key, v]) => ({ key, ...v }));
  const advisory = list.find((f) => (f.key ?? f.featureKey) === 'ai.review_advisory');
  // A plan version made before the key simply does not carry it.
  if (!body) console.warn(`! ${speaker.name}: the plan could not be read — check it before recording`);
  else if (advisory?.enabled) console.warn(`! ${speaker.name}: ai.review_advisory is ON — every hand-in is a PAID review. Record from a free account.`);
  else console.log(`${speaker.name}: no AI review on the plan, hand-ins are free`);
}

// ── Hand-ins ────────────────────────────────────────────────────────────────
const keys = [...new Set(cards.map((c) => c.exercise))];
const keyOfId = new Map();
for (const key of keys) {
  const title = exerciseData.find((d) => d.key === key).content.title;
  const found = rows('content_db', `select id::text from exercises where content->>'title' = ${quote(title)} and deleted_at is null`);
  if (found.length === 0) console.warn(`! ${key} «${title}» is not on this stand`);
  for (const { id } of found) keyOfId.set(id, key);
}
const attempts = rows(
  'exercises_db',
  `select id, user_id, exercise_id, submitted_at, submitted_answer->'recordings' as recordings from attempts
   where user_id in (${speakers.map((s) => quote(s.userId)).join(',')})
     and exercise_id in (${[...keyOfId.keys()].map(quote).join(',') || "''"})
     and submitted_at >= ${quote(since)} and jsonb_typeof(submitted_answer->'recordings') = 'array'
   order by submitted_at`,
);

const passFile = path.join(out, 'passes.json');
const passes = fs.existsSync(passFile) ? JSON.parse(fs.readFileSync(passFile, 'utf8')) : {};
const taken = new Set(Object.values(passes).map((p) => p.pass).filter(Boolean));
for (const attempt of attempts) {
  if (passes[attempt.id]) continue;
  const key = keyOfId.get(attempt.exercise_id);
  const free = cards.filter((c) => c.exercise === key && !taken.has(c.pass)).map((c) => c.pass);
  const pass = free.length ? Math.min(...free) : 0;
  if (pass) taken.add(pass);
  passes[attempt.id] = {
    pass,
    exercise: key,
    speaker: speakers.find((s) => s.userId === attempt.user_id).name,
    submittedAt: attempt.submitted_at,
  };
}
fs.writeFileSync(passFile, JSON.stringify(passes, null, 1) + '\n');

// ── Corrections made so far, by recording ───────────────────────────────────
const sheet = path.join(out, 'transcripts.md');
const done = new Map();
if (fs.existsSync(sheet)) {
  for (const block of fs.readFileSync(sheet, 'utf8').split(/^## /m).slice(1)) {
    const asset = block.match(/запись `([0-9a-f-]{36})`/)?.[1];
    const text = block
      .split('\n')
      .filter((line) => line.startsWith('>'))
      .map((line) => line.replace(/^>\s?/, ''))
      .join(' ')
      .trim();
    const heard = block.match(/^Услышал Whisper: (.*)$/m)?.[1] ?? '';
    if (asset) done.set(asset, { checked: /^Проверено: \[[xXхХ]\]/m.test(block), text, heard });
  }
  fs.copyFileSync(sheet, `${sheet}.bak`);
}

// ── Recordings and their words ──────────────────────────────────────────────
/** The signed link names `minio:9000`; from the host the same request goes to localhost under that Host. */
function download(url) {
  const { pathname, search, host } = new URL(url);
  return new Promise((resolve, reject) => {
    http
      .get({ host: 'localhost', port: 9000, path: pathname + search, headers: { host } }, (res) => {
        if (res.statusCode !== 200) return reject(new Error(`storage answered ${res.statusCode}`));
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      })
      .on('error', reject);
  });
}

async function wavOf(assetId) {
  const response = await fetch('http://localhost:3004/api/v1/internal/media/assets/playback', {
    method: 'POST',
    headers: { ...internal, 'content-type': 'application/json' },
    body: JSON.stringify({ ids: [assetId], variant: 'speech' }),
  });
  if (!response.ok) throw new Error(`media answered ${response.status}`);
  const [asset] = await response.json();
  if (!asset) throw new Error('no WAV yet (still processing) or the recording is gone');
  return download(asset.url);
}

async function transcribe(wav) {
  const response = await fetch('http://localhost:8001/v1/transcribe?model=nb-whisper-small-verbatim&language=no', {
    method: 'POST',
    headers: { 'content-type': 'audio/wav' },
    body: wav,
  }).catch(() => null);
  if (!response?.ok) throw new Error(`the recognizer ${response ? `answered ${response.status}` : 'is not running (up -d whisper)'}`);
  return (await response.json()).text.trim();
}

const found = new Map();
for (const attempt of attempts) {
  // `only` in passes.json: a later hand-in made to redo one prompt replaces just that one.
  const { pass, speaker, only } = passes[attempt.id];
  if (!pass) continue;
  for (const recording of attempt.recordings) {
    if (only && !only.includes(recording.itemId)) continue;
    const card = cards.find((c) => c.pass === pass && c.exercise === keyOfId.get(attempt.exercise_id) && c.item === recording.itemId);
    if (card) found.set(card.id, { card, speaker, recording });
  }
}

const blocks = [];
const texts = [];
let failed = 0;
for (const card of cards) {
  const hit = found.get(card.id);
  if (!hit) continue;
  const { speaker, recording } = hit;
  const asset = recording.assetId;
  let kept = done.get(asset);
  const file = path.join(out, `${card.id}.wav`);
  try {
    // The file is fetched again when the recording behind this id has changed.
    const stamp = `${file}.id`;
    const fresh = fs.existsSync(file) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === asset;
    if (!fresh) {
      fs.writeFileSync(file, await wavOf(asset));
      fs.writeFileSync(stamp, asset);
    }
    if (!kept) {
      const heard = await transcribe(fs.readFileSync(file));
      kept = { checked: false, text: scripts[card.id]?.text ?? heard, heard };
    }
  } catch (error) {
    failed += 1;
    console.warn(`! ${card.id}: ${error.message}`);
    if (!kept) continue;
  }
  blocks.push(
    [
      `## ${card.id} · ${card.exercise} · ${card.item} · заход ${card.pass} · ${speaker}`,
      '',
      `[послушать](${card.id}.wav) · ${Math.round(recording.seconds)} с · запись \`${asset}\``,
      '',
      `Услышал Whisper: ${kept.heard}`,
      '',
      ...(scripts[card.id] ? ['Ниже — текст, который надо было прочитать. Исправьте места, где сказано иначе.', ''] : []),
      `> ${kept.text}`,
      '',
      `Проверено: [${kept.checked ? 'x' : ' '}]`,
    ].join('\n'),
  );
  if (kept.checked) {
    texts.push({ id: card.id, exercise: card.exercise, item: card.item, task: card.task, speaker, assetId: asset, heard: kept.heard, text: kept.text });
  }
}

const head = [
  '# Расшифровки живых записей (план 104, З)',
  '',
  'Послушайте запись и исправьте строку после `>`: там должно быть ровно то, что сказано, с ошибками говорящего.',
  'Грамматику не поправляйте; «э-э» можно оставить или убрать. Ничего не слышно — оставьте строку после `>` пустой.',
  'Когда строка верна, поставьте `[x]`. Потом запустите скрипт ещё раз: он соберёт `texts.json`.',
].join('\n');
fs.writeFileSync(sheet, [head, ...blocks].join('\n\n') + '\n');
fs.writeFileSync(path.join(out, 'texts.json'), JSON.stringify(texts, null, 1) + '\n');

const missing = cards.filter((c) => !found.has(c.id));
console.log(`hand-ins: ${attempts.length}, recordings of the set: ${found.size}/${cards.length}, ticked: ${texts.length}`);
if (missing.length) console.log(`still to record — passes ${[...new Set(missing.map((c) => c.pass))].sort((a, b) => a - b).join(', ')}`);
if (failed) console.log(`${failed} recording(s) failed, run again`);
console.log(sheet);
