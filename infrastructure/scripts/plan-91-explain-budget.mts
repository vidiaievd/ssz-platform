// Usage (from services/ai-service, GEMINI_API_KEY in env): npx tsx ../../infrastructure/scripts/plan-91-explain-budget.mts
// Free tier: 20 requests a day per model — MAX_CALLS (20) per run, resumable through OUT, PAUSE_MS between calls.
// MODEL (default gemini-3.5-flash) is the provider's own model id; the Google adapter only. Run it for every model with thinking
// before binding it to pronunciation_explain / voice_review_explain (rule in CLAUDE.md, AI Service).
// Plan 91, W9: pronunciation_explain on gemini-3.5-flash at several thinking budgets, same prompt (v2, no base).
import { GoogleGenAI } from '@google/genai';
import { toGoogleCall } from '../../services/ai-service/src/modules/providers/infrastructure/google/google-request.mapper.ts';
import { pronunciationExplainRequestV2 } from '../../services/ai-service/src/modules/capabilities/pronunciation-explain/prompts/pronunciation-explain.v2.ts';

const cases = [
  { word: 'uskrevne', transcription: 'ʉskɾeːvnə', family: 'uu', symbols: ['UU0'], severity: 'major' },
  { word: 'kjenne', transcription: 'çɛnːə', family: 'kj', symbols: ['KJ'], severity: 'major' },
  { word: 'sjokolade', transcription: 'ʃʊkʊlɑːdə', family: 'sj', symbols: ['SJ'], severity: 'minor' },
  { word: 'øyne', transcription: 'øʏnə', family: 'oe', symbols: ['OE'], severity: 'major' },
  { word: 'sær', transcription: 'sæːr', family: 'ae', symbols: ['AE'], severity: 'minor' },
  { word: 'by', transcription: 'byː', family: 'y', symbols: ['Y'], severity: 'major' },
  { word: 'hatt', transcription: 'hɑtː', family: 'vowel_length', symbols: ['A'], severity: 'major' },
  { word: 'barn', transcription: 'bɑːɳ', family: 'retroflex', symbols: ['RN'], severity: 'major' },
  { word: 'gutten', transcription: 'ɡʉtːn̩', family: 'schwa', symbols: ['AX'], severity: 'minor' },
  { word: 'rød', transcription: 'ɾøː', family: 'r', symbols: ['R'], severity: 'major' },
];
const MODEL = process.env.MODEL ?? 'gemini-3.5-flash';
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const budgets = (process.env.BUDGETS ?? '2048,1024,512,0').split(',').map(Number);
import fs from 'node:fs';
const OUT = process.env.OUT ?? 'plan-91-explain-budget.jsonl';
const PAUSE_MS = Number(process.env.PAUSE_MS ?? 6000);
const done = new Set(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l); return `${r.word}:${r.budget}`; }) : []);
const keep = (r: any) => fs.appendFileSync(OUT, JSON.stringify(r) + '\n');
const LIMIT = Number(process.env.MAX_CALLS ?? 20);
let calls = 0;
for (const sound of cases) {
  for (const budget of budgets) {
    if (done.has(`${sound.word}:${budget}`)) continue;
    if (calls >= LIMIT) { console.error('call limit reached'); process.exit(0); }
    calls++;
    await new Promise((r) => setTimeout(r, PAUSE_MS));
    const req = pronunciationExplainRequestV2({ targetLanguage: 'Norwegian Bokmål', explanationLanguage: 'Russian', sounds: [sound as any] });
    const call = toGoogleCall(
      { ...req, maxOutputTokens: 2000, timeoutMs: 60000 } as any,
      { providerModelId: MODEL, features: { structuredOutput: 'native', maxOutput: 65536, thinkingReserve: budget } as any, provider: { code: 'google', baseUrl: null, apiVersion: null, credentialRef: null } },
    );
    const t0 = Date.now();
    let res: any;
    for (let k = 0; k < 4 && !res; k++) {
      try { res = await ai.models.generateContent(call.params); } catch (e: any) { console.error('retry', e?.status); if (e?.status === 429) break; await new Promise((r) => setTimeout(r, 4000 * (k + 1))); }
    }
    if (!res) { console.error('stopped: no answer (quota?)'); process.exit(1); }
    const u = res.usageMetadata ?? {};
    const text = res.text ?? '';
    let parsed: any = null; try { parsed = JSON.parse(text); } catch {}
    keep({ word: sound.word, budget, ms: Date.now() - t0, prompt: u.promptTokenCount, out: u.candidatesTokenCount, thoughts: u.thoughtsTokenCount ?? 0, total: u.totalTokenCount, explanation: parsed?.items?.[0]?.explanation ?? text, summary: parsed?.summary });
    console.error(sound.word, budget, u.thoughtsTokenCount ?? 0);
  }
}

