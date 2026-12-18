/*
 * Score candidate settings of v2 on the corpus, per meter. Readings are computed once per scenario.
 *
 * Usage (from ssz-platform/infrastructure/scripts/plan-91-f8): node grid.mts [meter...]   meters: web, web-novoicing, android, android-pcm
 */
import { androidReadings, webReadings, type Reading } from './features.mts';
import { createV2, type Params } from './v2.mts';
import { judge, scenarios, type Kind, type Outcome, type Scenario } from './corpus.mts';

const POLL = 90;
export const TIMING: Record<Kind, { silenceAfterMs: number; noSpeechMs: number; maxTakeMs: number }> = {
  frame: { silenceAfterMs: 1600, noSpeechMs: 7000, maxTakeMs: 15000 },
  word: { silenceAfterMs: 800, noSpeechMs: 7000, maxTakeMs: 10000 },
};

export const METERS: Record<string, (x: Float32Array, pre: boolean) => Reading[]> = {
  web: (x) => webReadings(x, POLL, true),
  'web-novoicing': (x) => webReadings(x, POLL, false),
  android: (x, pre) => androidReadings(x, POLL, false, !pre),
  'android-pcm': (x, pre) => androidReadings(x, POLL, true, !pre),
};

const r1 = (db: number) => (Number.isFinite(db) ? Math.max(-100, Math.min(-10, Math.round(db))) : db);
export function readingsOf(m: string, s: Scenario) {
  return {
    rs: METERS[m]!(s.samples, false).map((r) => ({ ...r, db: r1(r.db) })),
    pre: METERS[m]!(s.pre, true).map((r) => r1(r.db)),
  };
}

export function run(p: Params, rs: Reading[], pre: number[]): { verdict: 'stop' | 'silent'; atMs: number } {
  const d = createV2(p, pre);
  for (const r of rs) {
    const v = d.feed(r);
    if (v !== 'go') return { verdict: v, atMs: r.atMs };
  }
  return { verdict: 'stop', atMs: rs.at(-1)!.atMs };
}

export const BASE: Omit<Params, 'silenceAfterMs' | 'noSpeechMs' | 'maxTakeMs'> = {
  warmMs: 400,
  margin: 6,
  minSpeechMs: 150,
  holdMs: 1500,
  decayDbPerS: 2,
  voicingMin: null,
  belowPeak: 15,
  guardMs: 300,
  warmJump: 20,
  pollMs: POLL,
  priorQ: null,
};

export function score(
  cache: Array<{ s: Scenario; rs: Reading[]; pre: number[] }>,
  over: Partial<Params>,
  minSnr = -100,
): Record<Outcome, number> & { cost: number } {
  const t = { ok: 0, sent: 0, missed: 0, cut: 0, late: 0, cost: 0 };
  for (const { s, rs, pre } of cache) {
    if (-20 - s.bgDb < minSnr) continue;
    const p = { ...BASE, ...TIMING[s.kind], ...over } as Params;
    const r = run(p, rs, pre);
    const o = judge(s, r.verdict, r.atMs, p.silenceAfterMs);
    t[o]++;
  }
  // A lost voice is the worst; a spent attempt next; a late stop costs time only.
  t.cost = t.missed * 10 + t.cut * 8 + t.sent * 3 + t.late;
  return t;
}

if (import.meta.main) {
  const meters = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(METERS);
  const all = [...scenarios()];
  for (const m of meters) {
    const cache = all.map((s) => ({ s, ...readingsOf(m, s) }));
    const rows: string[] = [];
    for (const warmMs of [300, 450])
      for (const margin of [4, 5, 6, 8])
        for (const minSpeechMs of [150])
          for (const holdMs of [1500])
            for (const decayDbPerS of [1])
              for (const voicingMin of m.includes('novoicing') || m === 'android' ? [null] : [null, 0.65])
                for (const belowPeak of [12, 15])
                  for (const priorQ of [null, 0.5, 0.6, 0.7, 0.8]) {
                  const over = { warmMs, margin, minSpeechMs, holdMs, decayDbPerS, voicingMin, belowPeak, priorQ };
                  const all = score(cache, over);
                  const snr12 = score(cache, over, 12);
                  rows.push(`${snr12.cost}\t${all.cost}\t${JSON.stringify(over)}\tsnr≥12 ${JSON.stringify(snr12)}\tall ${JSON.stringify(all)}`);
                }
    rows.sort((a, b) => Number(a.split('\t')[0]) - Number(b.split('\t')[0]) || Number(a.split('\t')[1]) - Number(b.split('\t')[1]));
    console.log(`\n== ${m} (${rows.length} settings) — best by cost at SNR ≥ 12, then overall`);
    for (const r of rows.slice(0, 6)) console.log(r);
  }
}
