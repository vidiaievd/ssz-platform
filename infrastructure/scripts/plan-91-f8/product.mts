/*
 * The web's auto-stop as shipped (`src/features/student/pronunciation-trainer/auto-stop.ts`) on the corpus,
 * through its own background ear, with the emulated browser meter. Prints the table like baseline.md and,
 * with --fixture, writes the test fixture `background-takes.json` beside the auto-stop.
 *
 * Fixture: one row per take at −45 / −38 / −32 dBFS (SNR 25 / 18 / 12): `pre` and `take` are the readings
 * between takes and in the take, one character per reading — char code 135 + round(dBFS), dBFS clamped to −100…−10 — and the
 * voice edges, so the test judges the outcome with the same rule as here.
 *
 * Usage (from ssz-platform/infrastructure/scripts/plan-91-f8): node product.mts [--fixture]
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import * as web from '/home/dmytro/Documents/my-project/ssz-platform-web/src/features/student/pronunciation-trainer/auto-stop.ts';
import { webReadings } from './features.mts';
import { BACKGROUNDS, judge, LEVELS, ROOT, scenarios, type Outcome } from './corpus.mts';

const FIXTURE = '/home/dmytro/Documents/my-project/ssz-platform-web/src/features/student/pronunciation-trainer/__fixtures__/background-takes.json';
const enc = (db: number) => String.fromCharCode(135 + Math.max(-100, Math.min(-10, Math.round(db))));

const cells = new Map<string, Record<Outcome, number>>();
const fails: string[] = [];
const rows: Array<Record<string, unknown>> = [];
for (const s of scenarios()) {
  const timing = s.kind === 'frame' ? web.FRAME_TIMING : web.WORD_TIMING;
  const pre = webReadings(s.pre, web.AUTO_STOP_POLL_MS, false);
  const ear = web.createBackgroundEar();
  for (const r of pre) ear.hear(Math.max(-100, Math.min(-10, Math.round(r.db))), r.atMs);
  const take = webReadings(s.samples, web.AUTO_STOP_POLL_MS, false);
  const auto = web.createAutoStop(timing, ear.heard(pre.at(-1)!.atMs));
  let res: { verdict: 'stop' | 'silent'; atMs: number } = { verdict: 'stop', atMs: take.at(-1)!.atMs };
  for (const r of take) {
    // Rounded as in the fixture, so the table and the test agree.
    const v = auto.feed(Math.max(-100, Math.min(-10, Math.round(r.db))), r.atMs);
    if (v !== 'go') { res = { verdict: v, atMs: r.atMs }; break; }
  }
  const o = judge(s, res.verdict, res.atMs, timing.silenceAfterSpeechMs);
  const k = `${s.bg}|${s.bgDb}`;
  const c = cells.get(k) ?? { ok: 0, sent: 0, missed: 0, cut: 0, late: 0 };
  c[o]++;
  cells.set(k, c);
  if (o !== 'ok' && s.bgDb <= -32) fails.push(`${s.id}: ${o} ${res.verdict}@${res.atMs}`);
  if (s.bgDb >= -45 && s.bgDb <= -32)
    rows.push({
      id: s.id,
      kind: s.kind,
      voiceTo: s.voiceTo,
      outcome: o,
      pre: pre.map((r) => enc(Math.round(r.db))).join(''),
      take: take.map((r) => enc(Math.round(r.db))).join(''),
    });
}
const cell = (t: Record<Outcome, number>) => {
  const parts = (['sent', 'missed', 'cut', 'late'] as const).filter((k) => t[k] > 0).map((k) => `${k} ${t[k]}`);
  return parts.length ? parts.join(', ') : '✓';
};
console.log(`| background | ${LEVELS.map((l) => `${l} (SNR ${-20 - l})`).join(' | ')} |\n|---|${LEVELS.map(() => '---').join('|')}|`);
const sum = { ok: 0, sent: 0, missed: 0, cut: 0, late: 0 };
for (const bg of BACKGROUNDS) {
  console.log(`| ${bg} | ${LEVELS.map((l) => cell(cells.get(`${bg}|${l}`)!)).join(' | ')} |`);
  for (const l of LEVELS) for (const [k, v] of Object.entries(cells.get(`${bg}|${l}`)!)) sum[k as Outcome] += v;
}
console.log(`\nTotal ${JSON.stringify(sum)}\n` + fails.join('\n'));
if (process.argv.includes('--fixture')) {
  writeFileSync(FIXTURE, JSON.stringify({ about: 'plan 91, pronunciation phase 8 — see auto-stop.corpus.test.ts', rows }, null, 0) + '\n');
  console.log(`fixture: ${rows.length} takes → ${FIXTURE}`);
}
