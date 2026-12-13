// Whether Azure's pronunciation scores tell a learner's error on the sounds no family scores yet
// (plan 91, pronunciation file, phase 3, R2): long e, h, ng, aspiration, clear l, voiced finals,
// s between vowels, no softening before i / e, no akanye, diphthongs, o read as [u], silent letters.
//
// Every word is said on its own (the context a drill word is said in after F1) and sent to
// ai-service `internal/sentence-checks` without a target and with `explain: false`; the answer's
// sounds (named by the lexicon, scored by Azure) are kept whole:
//   ok      — Azure TTS of the word as written, by three Norwegian voices: the right sound;
//   ipa     — the lexicon's IPA through SSML <phoneme>, one voice: the control that the IPA is heard
//             as the word (the pilot of R1 showed an IPA y is not);
//   sub     — the same IPA with only the learner's error on the sound, two voices: the error alone;
//   accent  — a Russian or Ukrainian voice reading the word in Cyrillic: the error as a learner makes
//             it, with every other habit of the accent around it.
// A sound «tells» the error when its score on every right take is above its score on every error
// take. Results: `<OUT_DIR>/takes.jsonl` (resumable), `<OUT_DIR>/report.md`.
//
// Costs: one Azure Speech call per take (≈ 1 credit of the learner's `ai.practice`), one Azure TTS
// call per take (F0 tier: ≤ 20 a minute). Takes are deleted from media after the check.
//
// Usage (from infrastructure/, Node 22.6+, ffmpeg on PATH):
//   node --experimental-strip-types scripts/plan-91-accent-sounds.mts
// Env: SOUNDS (keys, comma list), WORDS (only these words, comma list), OUT_DIR, STUDENT_EMAIL, DEV_PASSWORD, GATEWAY, AI, MEDIA, REPORT_ONLY=1.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GATEWAY = process.env.GATEWAY ?? 'http://localhost';
const AI = process.env.AI ?? 'http://localhost:3010';
const MEDIA = process.env.MEDIA ?? 'http://localhost:3004';
const STUDENT_EMAIL = process.env.STUDENT_EMAIL ?? 'live-91-r1@example.test';
const PASSWORD = process.env.DEV_PASSWORD ?? '!Password1234';
const OUT_DIR = path.resolve(process.env.OUT_DIR ?? 'plan-91-accent-sounds');
/** Only these words of the sounds asked for (a rerun of candidates); all when unset. */
const onlyWords = process.env.WORDS ? new Set(process.env.WORDS.split(',').map((w) => w.trim()).filter((w) => w !== '')) : null;
const TTS_INTERVAL_MS = 3_100;
const NB_VOICES = ['nb-NO-FinnNeural', 'nb-NO-PernilleNeural', 'nb-NO-IselinNeural'];
const SUB_VOICES = ['nb-NO-FinnNeural', 'nb-NO-IselinNeural'];
const RU = 'ru-RU-DmitryNeural';
const UK = 'uk-UA-OstapNeural';

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.resolve(here, '../.env.dev');
const token = readEnv('INTERNAL_SERVICE_TOKEN');
const speechKey = readEnv('AZURE_SPEECH_KEY');
const redisPassword = readEnv('REDIS_PASSWORD');
const internal = { 'x-internal-token': token };

// --- The sounds --------------------------------------------------------------------------------

interface WordPlan {
  word: string;
  /** The lexicon's IPA as Azure's SSML reads it (primary stress `ˈ`, no tie bars, `iː` for NB Uttale's `ɪː`). */
  ipa: string;
  /** The sound judged: its IPA as the lexicon names it, the nth occurrence (default the first). */
  target: string | null;
  nth?: number;
  /** The IPA with the learner's error only; null where the voice cannot say it (aspiration). */
  sub: string | null;
  /** The word in Cyrillic as the learner reads it (U+0301 after the stressed vowel), per voice. */
  accent: Array<[voice: string, text: string]>;
}

interface SoundPlan {
  key: string;
  title: string;
  error: string;
  words: WordPlan[];
}

const A = '́';

const SOUNDS: SoundPlan[] = [
  {
    key: 'long_e',
    title: 'Long e [eː]',
    error: 'open «э» [ɛː]',
    words: [
      { word: 'se', ipa: 'ˈseː', target: 'eː', sub: 'ˈsɛː', accent: [[RU, 'сэ']] },
      { word: 'tre', ipa: 'ˈtreː', target: 'eː', sub: 'ˈtrɛː', accent: [[RU, 'трэ']] },
      { word: 'pen', ipa: 'ˈpeːn', target: 'eː', sub: 'ˈpɛːn', accent: [[RU, 'пэн']] },
      { word: 'lese', ipa: 'ˈleː.sə', target: 'eː', sub: 'ˈlɛː.sə', accent: [[RU, `лэ${A}сэ`]] },
      { word: 'med', ipa: 'ˈmeː', target: 'eː', sub: 'ˈmɛː', accent: [[RU, 'мэ']] },
    ],
  },
  {
    key: 'h',
    title: 'h [h]',
    error: 'Russian «х» [x] (Ukrainian «г» [ɦ] is near enough)',
    words: [
      { word: 'han', ipa: 'ˈhɑn', target: 'h', sub: 'ˈxɑn', accent: [[RU, 'хан'], [UK, 'ган']] },
      { word: 'har', ipa: 'ˈhɑːr', target: 'h', sub: 'ˈxɑːr', accent: [[RU, 'хар'], [UK, 'гар']] },
      { word: 'ha', ipa: 'ˈhɑː', target: 'h', sub: 'ˈxɑː', accent: [[RU, 'ха'], [UK, 'га']] },
      { word: 'hun', ipa: 'ˈhʉn', target: 'h', sub: 'ˈxʉn', accent: [[RU, 'хун'], [UK, 'гун']] },
      // Phase 5, session 2: candidates for the drill's words (rung 1 and 2).
      { word: 'hus', ipa: 'ˈhʉːs', target: 'h', sub: 'ˈxʉːs', accent: [[RU, 'хус'], [UK, 'гус']] },
      { word: 'hat', ipa: 'ˈhɑːt', target: 'h', sub: 'ˈxɑːt', accent: [[RU, 'хат'], [UK, 'гат']] },
      { word: 'hav', ipa: 'ˈhɑːv', target: 'h', sub: 'ˈxɑːv', accent: [[RU, 'хав'], [UK, 'гав']] },
      { word: 'hel', ipa: 'ˈheːl', target: 'h', sub: 'ˈxeːl', accent: [[RU, 'хел'], [UK, 'гел']] },
      { word: 'hals', ipa: 'ˈhɑls', target: 'h', sub: 'ˈxɑls', accent: [[RU, 'халс'], [UK, 'галс']] },
      { word: 'hage', ipa: 'ˈhɑː.gə', target: 'h', sub: 'ˈxɑː.gə', accent: [[RU, `ха${A}ге`], [UK, `га${A}ге`]] },
      { word: 'huske', ipa: 'ˈhʉ.skə', target: 'h', sub: 'ˈxʉ.skə', accent: [[RU, `ху${A}ске`], [UK, `гу${A}ске`]] },
      { word: 'heter', ipa: 'ˈheː.tər', target: 'h', sub: 'ˈxeː.tər', accent: [[RU, `хе${A}тер`], [UK, `ге${A}тер`]] },
      { word: 'hente', ipa: 'ˈhɛn.tə', target: 'h', sub: 'ˈxɛn.tə', accent: [[RU, `хе${A}нте`], [UK, `ге${A}нте`]] },
      { word: 'henne', ipa: 'ˈhɛ.nə', target: 'h', sub: 'ˈxɛ.nə', accent: [[RU, `хе${A}нне`], [UK, `ге${A}нне`]] },
      { word: 'hotell', ipa: 'hʊ.ˈtɛl', target: 'h', sub: 'xʊ.ˈtɛl', accent: [[RU, `хоте${A}лл`], [UK, `готе${A}лл`]] },
      { word: 'hilse', ipa: 'ˈhɪl.sə', target: 'h', sub: 'ˈxɪl.sə', accent: [[RU, `хи${A}лсе`], [UK, `гі${A}лсе`]] },
      { word: 'hytte', ipa: 'ˈhʏ.tə', target: 'h', sub: 'ˈxʏ.tə', accent: [[RU, `хю${A}тте`], [UK, `гю${A}тте`]] },
    ],
  },
  {
    key: 'ng',
    title: 'ng [ŋ]',
    error: '«н» + «г» [ŋg]',
    words: [
      { word: 'ting', ipa: 'ˈtɪŋ', target: 'ŋ', sub: 'ˈtɪŋg', accent: [[RU, 'тинг']] },
      { word: 'mange', ipa: 'ˈmɑŋ.ə', target: 'ŋ', sub: 'ˈmɑŋ.gə', accent: [[RU, `ма${A}нге`]] },
      { word: 'ingen', ipa: 'ˈɪŋ.ən', target: 'ŋ', sub: 'ˈɪŋ.gən', accent: [[RU, `и${A}нген`]] },
      { word: 'lenge', ipa: 'ˈlɛŋ.ə', target: 'ŋ', sub: 'ˈlɛŋ.gə', accent: [[RU, `ле${A}нге`]] },
      { word: 'penger', ipa: 'ˈpɛŋ.ər', target: 'ŋ', sub: 'ˈpɛŋ.gər', accent: [[RU, `пе${A}нгер`]] },
    ],
  },
  {
    key: 'aspiration',
    title: 'Aspirated p / t / k',
    error: 'without aspiration (Russian и Ukrainian stops)',
    words: [
      { word: 'ta', ipa: 'ˈtɑː', target: 't', sub: null, accent: [[RU, 'та'], [UK, 'та']] },
      { word: 'på', ipa: 'ˈpoː', target: 'p', sub: null, accent: [[RU, 'по'], [UK, 'по']] },
      { word: 'kan', ipa: 'ˈkɑn', target: 'k', sub: null, accent: [[RU, 'кан'], [UK, 'кан']] },
      { word: 'tak', ipa: 'ˈtɑːk', target: 't', sub: null, accent: [[RU, 'так'], [UK, 'так']] },
      { word: 'pen', ipa: 'ˈpeːn', target: 'p', sub: null, accent: [[RU, 'пэн'], [UK, 'пен']] },
    ],
  },
  {
    key: 'clear_l',
    title: 'Clear l [l]',
    error: 'dark Russian «л» [ɫ] at the end and before a, o, u',
    words: [
      { word: 'skal', ipa: 'ˈskɑl', target: 'l', sub: 'ˈskɑɫ', accent: [[RU, 'скал']] },
      { word: 'vil', ipa: 'ˈvɪl', target: 'l', sub: 'ˈvɪɫ', accent: [[RU, 'вил']] },
      { word: 'til', ipa: 'ˈtɪl', target: 'l', sub: 'ˈtɪɫ', accent: [[RU, 'тил']] },
      { word: 'alle', ipa: 'ˈɑ.lə', target: 'l', sub: 'ˈɑ.ɫə', accent: [[RU, `а${A}лле`]] },
      { word: 'lang', ipa: 'ˈlɑŋ', target: 'l', sub: 'ˈɫɑŋ', accent: [[RU, 'ланг']] },
      // Phase 5, session 2: candidates for the drill's words (rung 1 and 2).
      { word: 'ball', ipa: 'ˈbɑl', target: 'l', sub: 'ˈbɑɫ', accent: [[RU, 'бал']] },
      { word: 'salt', ipa: 'ˈsɑlt', target: 'l', sub: 'ˈsɑɫt', accent: [[RU, 'салт']] },
      { word: 'smal', ipa: 'ˈsmɑːl', target: 'l', sub: 'ˈsmɑːɫ', accent: [[RU, 'смал']] },
      { word: 'lam', ipa: 'ˈlɑm', target: 'l', sub: 'ˈɫɑm', accent: [[RU, 'лам']] },
      { word: 'kald', ipa: 'ˈkɑl', target: 'l', sub: 'ˈkɑɫ', accent: [[RU, 'калд']] },
      { word: 'lov', ipa: 'ˈloːv', target: 'l', sub: 'ˈɫoːv', accent: [[RU, 'лов']] },
      { word: 'lage', ipa: 'ˈlɑː.gə', target: 'l', sub: 'ˈɫɑː.gə', accent: [[RU, `ла${A}ге`]] },
      { word: 'lampe', ipa: 'ˈlɑm.pə', target: 'l', sub: 'ˈɫɑm.pə', accent: [[RU, `ла${A}мпе`]] },
      { word: 'lomme', ipa: 'ˈlʊ.mə', target: 'l', sub: 'ˈɫʊ.mə', accent: [[RU, `ло${A}мме`]] },
      { word: 'kalle', ipa: 'ˈkɑ.lə', target: 'l', sub: 'ˈkɑ.ɫə', accent: [[RU, `ка${A}лле`]] },
      { word: 'alder', ipa: 'ˈɑl.dər', target: 'l', sub: 'ˈɑɫ.dər', accent: [[RU, `а${A}лдер`]] },
      { word: 'lukke', ipa: 'ˈlʊ.kə', target: 'l', sub: 'ˈɫʊ.kə', accent: [[RU, `лу${A}кке`]] },
      { word: 'male', ipa: 'ˈmɑː.lə', target: 'l', sub: 'ˈmɑː.ɫə', accent: [[RU, `ма${A}ле`]] },
    ],
  },
  {
    key: 'voiced_final',
    title: 'Voiced finals b, d, g, v',
    error: 'devoiced (Russian only): dag → «дак»',
    words: [
      { word: 'dag', ipa: 'ˈdɑːg', target: 'g', sub: 'ˈdɑːk', accent: [[RU, 'даг']] },
      { word: 'jobb', ipa: 'ˈjɔb', target: 'b', sub: 'ˈjɔp', accent: [[RU, 'йобб']] },
      { word: 'liv', ipa: 'ˈliːv', target: 'ʋ', sub: 'ˈliːf', accent: [[RU, 'лив']] },
      { word: 'av', ipa: 'ˈɑːv', target: 'ʋ', sub: 'ˈɑːf', accent: [[RU, 'ав']] },
    ],
  },
  {
    key: 's_between_vowels',
    title: 's between vowels [s]',
    error: '[z]',
    words: [
      { word: 'lese', ipa: 'ˈleː.sə', target: 's', sub: 'ˈleː.zə', accent: [[RU, `ле${A}зе`]] },
      { word: 'viser', ipa: 'ˈviː.sər', target: 's', sub: 'ˈviː.zər', accent: [[RU, `ви${A}зер`]] },
      { word: 'spise', ipa: 'ˈspiː.sə', target: 's', nth: 2, sub: 'ˈspiː.zə', accent: [[RU, `спи${A}зе`]] },
      { word: 'pasient', ipa: 'pɑ.sɪ.ˈɛnt', target: 's', sub: 'pɑ.zɪ.ˈɛnt', accent: [[RU, `пазие${A}нт`]] },
    ],
  },
  {
    key: 'softening',
    title: 'No softening before i / e',
    error: 'soft «ть», «нь», «дь», «мь»',
    words: [
      { word: 'ti', ipa: 'ˈtiː', target: 't', sub: 'ˈtʲiː', accent: [[RU, 'ти']] },
      { word: 'ni', ipa: 'ˈniː', target: 'n', sub: 'ˈnʲiː', accent: [[RU, 'ни']] },
      { word: 'de', ipa: 'ˈdiː', target: 'd', sub: 'ˈdʲiː', accent: [[RU, 'ди']] },
      { word: 'til', ipa: 'ˈtɪl', target: 't', sub: 'ˈtʲɪl', accent: [[RU, 'тиль']] },
      { word: 'men', ipa: 'ˈmɛn', target: 'm', sub: 'ˈmʲɛn', accent: [[RU, 'мен']] },
    ],
  },
  {
    key: 'akanye',
    title: 'Unstressed o said in full',
    error: 'akanye (Russian only): kontor → «кантор»',
    words: [
      { word: 'kontor', ipa: 'kʊn.ˈtuːr', target: 'ʊ', sub: 'kɑn.ˈtuːr', accent: [[RU, `канто${A}р`]] },
      { word: 'forstå', ipa: 'fɔ.ˈʂtoː', target: 'ɔ', sub: 'fɑ.ˈʂtoː', accent: [[RU, `фашто${A}`]] },
      { word: 'problem', ipa: 'prʊ.ˈbleːm', target: 'ʊ', sub: 'prɑ.ˈbleːm', accent: [[RU, `прабле${A}м`]] },
      { word: 'politi', ipa: 'pʊ.lɪ.ˈtiː', target: 'ʊ', sub: 'pɑ.lɪ.ˈtiː', accent: [[RU, `палити${A}`]] },
    ],
  },
  {
    key: 'diphthong',
    title: 'Diphthongs ei, øy, au',
    error: '«ей», «ой», «а-у»',
    words: [
      { word: 'nei', ipa: 'ˈnæɪ', target: 'æɪ', sub: 'ˈnɛj', accent: [[RU, 'ней'], [UK, 'ней']] },
      { word: 'jeg', ipa: 'ˈjæɪ', target: 'æɪ', sub: 'ˈjɛj', accent: [[RU, 'йей'], [UK, 'йей']] },
      { word: 'øy', ipa: 'ˈœʏ', target: 'œʏ', sub: 'ˈɔj', accent: [[RU, 'ой'], [UK, 'ой']] },
      { word: 'høy', ipa: 'ˈhœʏ', target: 'œʏ', sub: 'ˈhɔj', accent: [[RU, 'хой'], [UK, 'гой']] },
      { word: 'pause', ipa: 'ˈpæʉ.sə', target: 'æʉ', sub: 'ˈpɑ.ʊ.sə', accent: [[RU, `па${A}узэ`], [UK, `па${A}узе`]] },
      { word: 'sau', ipa: 'ˈsæʉ', target: 'æʉ', sub: 'ˈsɑ.ʊ', accent: [[RU, `са${A}у`], [UK, `са${A}у`]] },
    ],
  },
  {
    key: 'o_as_u',
    title: 'o read as [uː]',
    error: 'read as «о»',
    words: [
      { word: 'bok', ipa: 'ˈbuːk', target: 'uː', sub: 'ˈboːk', accent: [[RU, 'бок']] },
      { word: 'to', ipa: 'ˈtuː', target: 'uː', sub: 'ˈtoː', accent: [[RU, 'то']] },
      { word: 'god', ipa: 'ˈguː', target: 'uː', sub: 'ˈgoːd', accent: [[RU, 'год']] },
      { word: 'skole', ipa: 'ˈskuː.lə', target: 'uː', sub: 'ˈskoː.lə', accent: [[RU, `ско${A}ле`]] },
      { word: 'sol', ipa: 'ˈsuːl', target: 'uː', sub: 'ˈsoːl', accent: [[RU, 'сол']] },
    ],
  },
  {
    key: 'silent',
    title: 'Silent letters (hv-, hj-, -g, -t)',
    error: 'every letter read',
    words: [
      { word: 'hva', ipa: 'ˈvɑː', target: null, sub: 'ˈhvɑː', accent: [[RU, 'хва']] },
      { word: 'hjem', ipa: 'ˈjɛm', target: null, sub: 'ˈhjɛm', accent: [[RU, 'хйем']] },
      { word: 'og', ipa: 'ˈoː', target: null, sub: 'ˈɔg', accent: [[RU, 'ог']] },
      { word: 'viktig', ipa: 'ˈvɪk.tɪ', target: null, sub: 'ˈvɪk.tɪg', accent: [[RU, `ви${A}ктиг`]] },
      { word: 'det', ipa: 'ˈdeː', target: null, sub: 'ˈdɛt', accent: [[RU, 'дет']] },
    ],
  },
];

// --- Helpers -----------------------------------------------------------------------------------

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const short = (voice: string) => voice.replace(/^[a-z]{2}-[A-Z]{2}-|Neural$/g, '');

// --- Takes -------------------------------------------------------------------------------------

interface Take {
  id: string;
  sound: string;
  word: string;
  kind: 'ok' | 'ipa' | 'sub' | 'accent';
  voice: string;
  /** SSML inside <voice>. */
  ssml: string;
  lang: string;
}

const phoneme = (ipa: string, word: string) => `<phoneme alphabet="ipa" ph="${ipa}">${word}</phoneme>`;

function takesOf(only: Set<string> | null): Take[] {
  const out: Take[] = [];
  const said = new Set<string>();
  for (const s of SOUNDS) {
    if (only && !only.has(s.key)) continue;
    for (const w of s.words) {
      if (onlyWords && !onlyWords.has(w.word)) continue;
      const id = (kind: string, voice: string) => `${s.key}_${w.word}_${kind}_${short(voice)}`;
      // The right takes of a word are one set, whichever sound it serves (pen, lese, til serve two).
      if (!said.has(w.word)) {
        said.add(w.word);
        const rightId = (kind: string, voice: string) => `word_${w.word}_${kind}_${short(voice)}`;
        for (const v of NB_VOICES) out.push({ id: rightId('ok', v), sound: s.key, word: w.word, kind: 'ok', voice: v, ssml: w.word, lang: 'nb-NO' });
        out.push({ id: rightId('ipa', NB_VOICES[0]!), sound: s.key, word: w.word, kind: 'ipa', voice: NB_VOICES[0]!, ssml: phoneme(w.ipa, w.word), lang: 'nb-NO' });
      }
      if (w.sub) {
        for (const v of SUB_VOICES) out.push({ id: id('sub', v), sound: s.key, word: w.word, kind: 'sub', voice: v, ssml: phoneme(w.sub, w.word), lang: 'nb-NO' });
      }
      for (const [v, text] of w.accent) out.push({ id: id('accent', v), sound: s.key, word: w.word, kind: 'accent', voice: v, ssml: text, lang: v.slice(0, 5) });
    }
  }
  return out;
}

// --- Speech ------------------------------------------------------------------------------------

let ttsBase: string | null = null;
let lastTts = 0;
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
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${take.lang}">` +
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
        'User-Agent': 'ssz-plan91-r2',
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
  sound: string;
  word: string;
  kind: Take['kind'];
  voice: string;
  status: string;
  reason: string | null;
  wordAccuracy: number | null;
  /** Every sound of the word as named and scored: [symbol, accuracy]. */
  sounds: Array<[string, number]> | null;
  /** Azure heard more words than the one asked for (an inserted one) — kept as text. */
  words: string[];
}

async function check(take: Take, userId: string, assetId: string): Promise<Heard> {
  const base = { id: take.id, sound: take.sound, word: take.word, kind: take.kind, voice: short(take.voice) };
  for (let i = 0; i < 5; i++) {
    freeTries(userId, take.word);
    const res = await json('POST', `${AI}/api/v1/internal/sentence-checks`, {
      schoolId: null,
      userId,
      language: 'nb',
      explanationLanguage: 'en',
      sentence: take.word,
      recordingAssetId: assetId,
      explain: false,
    }, internal);
    if (res.status !== 200) throw new Error(`sentence-checks → ${res.status} ${JSON.stringify(res.body)}`);
    const o = res.body;
    if (o.status === 'failed' && o.errorCode === 'recording_not_ready') {
      await sleep(1_500);
      continue;
    }
    if (o.status !== 'ok') return { ...base, status: o.status, reason: o.reason ?? o.errorCode, wordAccuracy: null, sounds: null, words: [] };
    const words = (o.feedback?.words ?? []) as Array<{ text: string; accuracy?: number; phonemes?: Array<{ symbol: string; accuracy?: number }> }>;
    const w = words.find((x) => x.text.toLowerCase().replace(/[^a-zæøå]/g, '') === take.word);
    return {
      ...base,
      status: 'ok',
      reason: null,
      wordAccuracy: w?.accuracy ?? null,
      sounds: w?.phonemes ? w.phonemes.map((p) => [p.symbol, Math.round(p.accuracy ?? 0)] as [string, number]) : null,
      words: words.map((x) => `${x.text}:${Math.round(x.accuracy ?? 0)}`),
    };
  }
  throw new Error(`${take.id}: the recording was never ready`);
}

// --- Report ------------------------------------------------------------------------------------

/** The target's score in a take: the nth sound named as the target (the lexicon names it the same in every take). */
function targetScore(h: Heard, w: WordPlan): number | null {
  if (!w.target || !h.sounds) return null;
  const hits = h.sounds.filter(([s]) => s === w.target);
  return hits[(w.nth ?? 1) - 1]?.[1] ?? null;
}

function report(heard: Heard[]): string {
  const lines: string[] = [];
  lines.push(`# R2 · learner errors on unscored sounds — ${new Date().toISOString().slice(0, 10)}`, '');
  lines.push('Each word said alone. Cell: the target sound\'s score (0–100) per take, word score in brackets; «—» not measured.');
  lines.push('Tells = every right take (ok, ipa) scores the sound above every error take (sub, accent).', '');
  lines.push('| sound | words | tells (sub) | tells (accent) | right min | sub max | accent max |', '|---|---|---|---|---|---|---|');
  const detail: string[] = [];
  for (const s of SOUNDS) {
    const words = new Set(s.words.map((w) => w.word));
    const rows = heard.filter((h) => h.sound === s.key || ((h.kind === 'ok' || h.kind === 'ipa') && words.has(h.word)));
    if (rows.length === 0) continue;
    let tellsSub = 0;
    let tellsAccent = 0;
    let subWords = 0;
    const all = { right: [] as number[], sub: [] as number[], accent: [] as number[] };
    detail.push('', `## ${s.title} — error: ${s.error}`, '');
    detail.push('| word | ok Finn | ok Pernille | ok Iselin | ipa | sub Finn | sub Iselin | accent ru | accent uk | sounds (ok Finn) |');
    detail.push('|---|---|---|---|---|---|---|---|---|---|');
    for (const w of s.words) {
      const of = (kind: Take['kind'], voice: string) => rows.find((h) => h.word === w.word && h.kind === kind && h.voice === voice);
      const sc = (h: Heard | undefined) => (h ? targetScore(h, w) : null);
      const cell = (h: Heard | undefined) => {
        if (!h) return '·';
        if (h.status !== 'ok') return `— ${h.reason}`;
        const t = sc(h);
        return `${t ?? '—'} (${h.wordAccuracy ?? '—'})`;
      };
      const right = ['Finn', 'Pernille', 'Iselin'].map((v) => sc(of('ok', v))).concat([sc(of('ipa', 'Finn'))]).filter((x): x is number => x !== null);
      const sub = ['Finn', 'Iselin'].map((v) => sc(of('sub', v))).filter((x): x is number => x !== null);
      const accent = ['Dmitry', 'Ostap'].map((v) => sc(of('accent', v))).filter((x): x is number => x !== null);
      all.right.push(...right);
      all.sub.push(...sub);
      all.accent.push(...accent);
      const lo = right.length ? Math.min(...right) : null;
      if (w.sub) subWords++;
      if (lo !== null && sub.length && Math.max(...sub) < lo) tellsSub++;
      if (lo !== null && accent.length && Math.max(...accent) < lo) tellsAccent++;
      const finn = of('ok', 'Finn');
      detail.push(
        `| ${w.word} | ${cell(finn)} | ${cell(of('ok', 'Pernille'))} | ${cell(of('ok', 'Iselin'))} | ${cell(of('ipa', 'Finn'))}` +
          ` | ${cell(of('sub', 'Finn'))} | ${cell(of('sub', 'Iselin'))} | ${cell(of('accent', 'Dmitry'))} | ${cell(of('accent', 'Ostap'))}` +
          ` | ${finn?.sounds?.map(([a, b]) => `${a || '?'}:${b}`).join(' ') ?? ''} |`,
      );
      if (!w.target) {
        // Silent letters: no sound of its own — the whole word's sounds per take.
        for (const h of rows.filter((x) => x.word === w.word && x.kind !== 'ok')) {
          detail.push(`|  | ${h.kind} ${h.voice} | ${h.sounds?.map(([a, b]) => `${a || '?'}:${b}`).join(' ') ?? h.reason} | word ${h.wordAccuracy ?? '—'} | ${h.words.join(' ')} | | | | | |`);
        }
      }
    }
    const mn = (x: number[]) => (x.length ? Math.min(...x) : '—');
    const mx = (x: number[]) => (x.length ? Math.max(...x) : '—');
    lines.push(`| ${s.title} | ${s.words.length} | ${subWords ? `${tellsSub}/${subWords}` : '—'} | ${tellsAccent}/${s.words.length} | ${mn(all.right)} | ${mx(all.sub)} | ${mx(all.accent)} |`);
  }
  return [...lines, ...detail].join('\n');
}

// --- Run ---------------------------------------------------------------------------------------

function loadDone(file: string): Heard[] {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Heard);
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, 'takes.jsonl');
  const only = process.env.SOUNDS ? new Set(process.env.SOUNDS.split(',').map((s) => s.trim())) : null;
  const takes = takesOf(only);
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
  const prepare = async (take: Take): Promise<string> => {
    const audio = await speak(take);
    const assetId = await upload(await fresh(), label, audio);
    await ready(assetId);
    return assetId;
  };
  const prepared = new Map<number, Promise<string>>();
  const ahead = (i: number) => {
    if (i < todo.length && !prepared.has(i)) {
      const p = prepare(todo[i]!);
      p.catch(() => undefined);
      prepared.set(i, p);
    }
  };
  for (const [i, take] of todo.entries()) {
    for (let j = i; j <= i + 2; j++) ahead(j);
    const assetId = await prepared.get(i)!;
    prepared.delete(i);
    const h = await check(take, userId, assetId);
    fs.appendFileSync(file, JSON.stringify(h) + '\n');
    console.log(`  ${String(i + 1).padStart(4)}/${todo.length} ${take.id.padEnd(34)} ${h.status} word=${h.wordAccuracy ?? '—'} ${h.sounds?.map(([a, b]) => `${a || '?'}:${b}`).join(' ') ?? h.reason ?? ''}`);
    await json('POST', `${MEDIA}/api/v1/internal/media/assets/${assetId}/discard`, { ownerId: userId }, internal);
  }
  finish();
}

main().catch((err) => {
  console.error(`FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
