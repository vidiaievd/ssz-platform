// Narrow grid around the chosen rule: minimum voice run and margin per meter, the prior at q 0.6 / 0.7.
import { scenarios } from './corpus.mts';
import { readingsOf, score } from './grid.mts';

const all = [...scenarios()];
for (const m of process.argv.slice(2)) {
  const cache = all.map((s) => ({ s, ...readingsOf(m, s) }));
  console.log(`== ${m}`);
  for (const minSpeechMs of [150, 250, 350])
    for (const margin of [4, 5, 6])
      for (const priorQ of [0.6, 0.7]) {
        const over = { warmMs: 300, margin, minSpeechMs, belowPeak: 12, priorQ, decayDbPerS: 1 };
        const a = score(cache, over, 12), b = score(cache, over);
        console.log(`${minSpeechMs}\t${margin}\t${priorQ}\tsnr≥12 sent ${a.sent} missed ${a.missed} cut ${a.cut} late ${a.late}\t| all sent ${b.sent} missed ${b.missed} cut ${b.cut} late ${b.late}`);
      }
}
