// Plan 104, N1: checks the labelled set for speech tasks. Prints counts only, never an intended
// mark of a single answer, so whoever labels blind (N2, N3) may run it.
//   node infrastructure/scripts/plan-104-set-check.mjs
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const SET = 'infrastructure/eval/plan-104-set';

const written = read(`${SET}/written.json`);
const synth = read(`${SET}/synth.json`);
const live = read(`${SET}/live.json`);
const intended = read(`${SET}/intended/intended.json`);
const exercises = Object.values(read('services/content-service/prisma/data/norsk-it/exercises.json')).flat();

const failures = [];
const check = (ok, message) => ok || failures.push(message);

check(written.length === 100, `written: ${written.length}, expected 100`);
check(synth.length === 50, `synth: ${synth.length}, expected 50`);
check(live.length === 50, `live: ${live.length}, expected 50`);

const all = [...written, ...synth, ...live];
const ids = new Set(all.map((row) => row.id));
check(ids.size === all.length, 'duplicate ids');
check(Object.keys(intended).length === ids.size && [...ids].every((id) => id in intended), 'intended marks and answers differ');
const texts = [...written, ...synth].map((row) => row.text);
check(new Set(texts).size === texts.length, 'duplicate texts');

for (const row of all) {
  const exercise = exercises.find((doc) => doc.key === row.exercise);
  const task = exercise?.speechTasks?.find((t) => t.task === row.task && (t.item ?? null) === (row.item ?? null));
  check(task, `${row.id}: no speech task ${row.task} on ${row.exercise} ${row.item ?? ''}`);
  if (exercise?.template === 'writing_task') {
    const { minWords, maxWords } = exercise.content.settings;
    const words = row.text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
    check(words >= minWords && words <= maxWords, `${row.id}: ${words} words, ${row.exercise} takes ${minWords}–${maxWords}`);
  }
}

const count = (rows) => {
  const totals = { yes: 0, partly: 0, no: 0 };
  for (const row of rows) totals[intended[row.id]] += 1;
  return totals;
};
const even = (name, rows) => {
  const totals = count(rows);
  console.log(name.padEnd(14), JSON.stringify(totals));
  const values = Object.values(totals);
  check(values.reduce((a, b) => a + b, 0) === rows.length, `${name}: an intended mark is not yes / partly / no`);
  check(Math.max(...values) - Math.min(...values) <= 1, `${name}: marks are not even`);
};
even('written', written);
even('synth', synth);
even('live', live);
even('spoken', [...synth, ...live]);

// Every written task and spoken prompt of the set has all three marks, or the set cannot tell them apart.
for (const [name, rows] of [['written', written], ['spoken', [...synth, ...live]]]) {
  const places = new Map();
  for (const row of rows) {
    const key = `${row.exercise} ${row.item ?? ''} ${row.task}`;
    places.set(key, [...(places.get(key) ?? []), row]);
  }
  for (const [key, group] of places) {
    check(Object.values(count(group)).every((n) => n > 0), `${name} ${key}: a mark is missing`);
  }
  console.log(`${name}: ${places.size} tasks or prompts`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('OK');
