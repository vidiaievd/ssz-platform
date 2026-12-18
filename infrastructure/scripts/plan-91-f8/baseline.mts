/*
 * Today's rule on the corpus: the web's `auto-stop.ts` on the emulated analyser, VoxOrd's `autoStop.ts`
 * on the emulated `getMaxAmplitude`. Writes research/f8/baseline.md.
 *
 * Usage (from ssz-platform/infrastructure/scripts/plan-91-f8): node baseline.mts
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import * as web from '/home/dmytro/Documents/my-project/ssz-platform-web/src/features/student/pronunciation-trainer/auto-stop.ts';
import * as vox from '/home/dmytro/Documents/my-project/VoxOrd/src/lib/pronunciationTrainer/autoStop.ts';
import { androidMeter, webMeter } from './audio.mts';
import { BACKGROUNDS, judge, LEVELS, ROOT, scenarios, type Outcome } from './corpus.mts';

type Lib = typeof web;
const PLATFORMS: Array<{ name: string; lib: Lib; meter: (x: Float32Array, p: number) => number[] }> = [
  { name: 'web', lib: web, meter: webMeter },
  { name: 'android', lib: vox as unknown as Lib, meter: androidMeter },
];

export function runRule(lib: Lib, levels: number[], kind: 'frame' | 'word') {
  const timing = kind === 'frame' ? lib.FRAME_TIMING : lib.WORD_TIMING;
  const judgeOf = lib.createAutoStop(timing);
  for (let i = 0; i < levels.length; i++) {
    const at = (i + 1) * lib.AUTO_STOP_POLL_MS;
    const v = judgeOf.feed(levels[i]!, at);
    if (v !== 'go') return { verdict: v, atMs: at, wait: timing.silenceAfterSpeechMs };
  }
  return { verdict: 'stop' as const, atMs: levels.length * lib.AUTO_STOP_POLL_MS, wait: timing.silenceAfterSpeechMs };
}

const tally = new Map<string, Record<Outcome, number>>();
const bad: string[] = [];
const blank = (): Record<Outcome, number> => ({ ok: 0, sent: 0, missed: 0, cut: 0, late: 0 });
for (const s of scenarios()) {
  for (const p of PLATFORMS) {
    const r = runRule(p.lib, p.meter(s.samples, p.lib.AUTO_STOP_POLL_MS), s.kind);
    const o = judge(s, r.verdict, r.atMs, r.wait);
    const key = `${p.name}|${s.bg}|${s.bgDb}`;
    const t = tally.get(key) ?? blank();
    t[o]++;
    tally.set(key, t);
    if (o !== 'ok' && s.bgDb <= -38)
      bad.push(`${p.name} ${s.id}: ${o} (${r.verdict} at ${r.atMs} ms, voice ${s.voiceFrom ?? '-'}–${s.voiceTo ?? '-'})`);
  }
}

const cell = (t: Record<Outcome, number>) => {
  const parts = (['sent', 'missed', 'cut', 'late'] as const).filter((k) => t[k] > 0).map((k) => `${k} ${t[k]}`);
  return parts.length ? parts.join(', ') : '✓';
};
let md = '# Ф8 · Today\'s auto-stop on the corpus\n\n';
md += 'Each cell: 10 takes (frame: background alone + 3 voices at 1.5 s + 1 voice at 0.5 s; word: same). ✓ = all right; otherwise counts of\n';
md += '`sent` (background alone sent — an attempt spent), `missed` (voice thrown away), `cut` (stopped inside the voice),\n';
md += '`late` (stopped > wait + 1 s after the voice — the background held it).\n\n';
for (const p of PLATFORMS) {
  md += `## ${p.name}\n\n| background | ${LEVELS.map((l) => `${l} dBFS (SNR ${-20 - l})`).join(' | ')} |\n|---|${LEVELS.map(() => '---').join('|')}|\n`;
  const sum = blank();
  for (const bg of BACKGROUNDS) {
    md += `| ${bg} | ${LEVELS.map((l) => cell(tally.get(`${p.name}|${bg}|${l}`)!)).join(' | ')} |\n`;
    for (const l of LEVELS) for (const [k, v] of Object.entries(tally.get(`${p.name}|${bg}|${l}`)!)) sum[k as Outcome] += v;
  }
  md += `\nTotal: ${JSON.stringify(sum)}\n\n`;
}
md += '## Failures at SNR ≥ 18 dB\n\n' + bad.map((b) => `- ${b}`).join('\n') + '\n';
writeFileSync(join(ROOT, 'baseline.md'), md);
console.log(md.split('## Failures')[0]);
