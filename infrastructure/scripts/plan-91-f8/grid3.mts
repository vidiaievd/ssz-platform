// The prior: which quantile of the readings between takes, and how much over it.
import { scenarios } from './corpus.mts';
import { readingsOf, score } from './grid.mts';

const all = [...scenarios()];
for (const m of process.argv.slice(2)) {
  const cache = all.map((s) => ({ s, ...readingsOf(m, s) }));
  const minSpeechMs = m.startsWith('android') ? 250 : 150;
  console.log(`== ${m} (min speech ${minSpeechMs})`);
  for (const priorQ of [0.6, 0.7, 0.8, 0.9])
    for (const priorLift of [0, 2, 4, 6])
      for (const margin of [4, 5]) {
        const over = { warmMs: 300, margin, minSpeechMs, belowPeak: 12, priorQ, priorLift, decayDbPerS: 1 };
        const a = score(cache, over, 12), b = score(cache, over);
        const mut = score(cache.filter((c) => c.s.id.endsWith('@mutter')), over, 12);
        console.log(`q${priorQ}\t+${priorLift}\tm${margin}\tsnr≥12 sent ${a.sent} missed ${a.missed} late ${a.late} (mutter missed ${mut.missed})\t| all sent ${b.sent} missed ${b.missed} cut ${b.cut} late ${b.late}`);
      }
}
