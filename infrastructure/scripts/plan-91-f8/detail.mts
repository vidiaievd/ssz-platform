/*
 * One setting of v2 on one meter, cell by cell like baseline.md, with the failing takes listed.
 * Usage: node detail.mts <meter> '<json overrides>' [minSnr]
 */
import { createV2, type Params } from './v2.mts';
import { BASE, readingsOf, TIMING } from './grid.mts';
import { BACKGROUNDS, judge, LEVELS, scenarios, type Outcome } from './corpus.mts';

const [meter = 'web', json = '{}', minSnr = '-100'] = process.argv.slice(2);
const over = JSON.parse(json) as Partial<Params>;
const cells = new Map<string, Record<Outcome, number>>();
const fails: string[] = [];
for (const s of scenarios()) {
  const p = { ...BASE, ...TIMING[s.kind], ...over } as Params;
  const { rs, pre } = readingsOf(meter, s);
  const d = createV2(p, pre);
  let res = { verdict: 'stop' as 'stop' | 'silent', atMs: 0 };
  for (const r of rs) {
    const v = d.feed(r);
    res.atMs = r.atMs;
    if (v !== 'go') { res.verdict = v; break; }
  }
  const o = judge(s, res.verdict, res.atMs, p.silenceAfterMs);
  const k = `${s.bg}|${s.bgDb}`;
  const c = cells.get(k) ?? { ok: 0, sent: 0, missed: 0, cut: 0, late: 0 };
  c[o]++; cells.set(k, c);
  if (o !== 'ok' && -20 - s.bgDb >= Number(minSnr)) fails.push(`${s.id}: ${o} ${res.verdict}@${res.atMs} voice ${s.voiceFrom ?? '-'}–${s.voiceTo ?? '-'} bg ${d.bg()?.toFixed(1)}`);
}
const cell = (t: Record<Outcome, number>) => {
  const parts = (['sent', 'missed', 'cut', 'late'] as const).filter((k) => t[k] > 0).map((k) => `${k} ${t[k]}`);
  return parts.length ? parts.join(', ') : '✓';
};
console.log(`| background | ${LEVELS.map((l) => `${l} (SNR ${-20 - l})`).join(' | ')} |\n|---|${LEVELS.map(() => '---').join('|')}|`);
for (const bg of BACKGROUNDS) console.log(`| ${bg} | ${LEVELS.map((l) => cell(cells.get(`${bg}|${l}`)!)).join(' | ')} |`);
console.log(fails.join('\n'));
