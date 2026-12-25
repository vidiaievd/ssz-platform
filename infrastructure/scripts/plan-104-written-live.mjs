// The advisory review of a written work (plan 104, К4): does `review_direct@3` mark the speech task and
// name the rule a mistake breaks? One model call a case, through the real gate, binding and ledger.
//
//   docker exec -i -e RABBITMQ_URL= -e USER_ID=<payer> [-e PAID=1] [-e ONLY=done] \
//     infrastructure-ai-service-1 node --input-type=module - < infrastructure/scripts/plan-104-written-live.mjs
//
// Free by default: prints the size of every request and calls nobody (SHOW=1 prints the requests).
// PAID=1 asks the bound model: 3 cases, 5–10 credits each, charged to USER_ID (Student+).
//
// done — asks for advice, with two planted errors → the task «yes», each error with its rule;
// half — the problem alone, asks for nothing → «partly»; other — a correct text about something else → «no».
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const at = (p) => import(pathToFileURL(`${process.cwd()}/dist/src/${p}.js`).href);
const cap = 'modules/capabilities';
const { toDirectSubject } = await at(`${cap}/review-direct/application/direct-subject`);
const { toDirectReview } = await at(`${cap}/review-direct/domain/direct-review`);
const { directReviewRequest } = await at(`${cap}/review-direct/prompts/prompts`);
const { toSpeechTaskMarks } = await at(`${cap}/speech-tasks/domain/speech-tasks`);

const { USER_ID, PAID, ONLY, SHOW } = process.env;
if (!USER_ID) throw new Error('USER_ID is required');

const CATALOG = [
  { atomId: 'nb:order.inversion', status: 'in_queue', ruleTitle: 'Порядок слов', title: 'Глагол на втором месте (инверсия)', description: 'I går prøvde jeg …' },
  { atomId: 'nb:tense.perfect-or-preterite', status: 'in_queue', ruleTitle: 'Времена', title: 'Perfektum или preteritum', description: 'I går — preteritum' },
  { atomId: 'nb:noun.definite', status: 'covered', ruleTitle: 'Существительное', title: 'Определённая форма', description: null },
];
const TASKS = [{
  itemKey: null, taskKey: 'be.raad',
  yes: 'Beskriver ett konkret problem og ber Silje om råd eller en prat om det.',
  partly: 'Problemet er med, men Silje blir ikke bedt om noe, eller hun blir bedt om hjelp uten å få vite hva problemet er.',
}];
const essay = (text) => ({
  template: 'writing_task', targetLanguage: 'nb', mode: 'letter',
  instruction: 'Skriv en melding til Silje, lederen din (60–100 ord).',
  prompt: 'Du er ny i jobben og står fast. Skriv til Silje.', source: '',
  letter: { register: 'informal', recipient: 'Silje' }, imageCaption: '',
  points: [{ text: 'Hvordan det går', required: true, keywords: [], phrased: false, ticked: true }],
  example: '', length: { words: text.split(/\s+/).length, paragraphs: 1, minWords: 0, maxWords: 0 },
  ai: { on: true, checks: { grammar: true, task: true, lexis: true, draft: false } },
  rubric: [{ id: 'lang', name: 'Språk', desc: 'Riktig verbtid og ordstilling.', weight: 1, levels: ['Vanskelig å forstå.', 'Gjennomgående feil.', 'Enkelte feil.', 'Få feil.'] }],
  text,
});
const CASES = [
  { name: 'done', expect: 'yes', text: 'Hei Silje! Det går bra i den nye jobben, men jeg står fast med tilgangen til testmiljøet. I går jeg prøvde å logge inn tre ganger, og hver gang fikk jeg en feilmelding. For to dager siden har jeg skrevet til support, men de har ikke svart ennå. Har du et råd til hva jeg kan gjøre nå? Kan vi ta en kort prat om det i morgen? Hilsen Olena' },
  { name: 'half', expect: 'partly', text: 'Hei Silje! Det går bra i den nye jobben, og teamet er hyggelig. Jeg har likevel et problem med tilgangen til testmiljøet. I går prøvde jeg å logge inn tre ganger, og hver gang fikk jeg en feilmelding. Derfor har jeg ikke testet den nye koden ennå. Ha en fin dag! Hilsen Olena' },
  { name: 'other', expect: 'no', text: 'Hei Silje! Takk for en hyggelig første uke. Alle i teamet har vært vennlige, og jeg har lært mye om produktet. I går spiste vi lunsj sammen, og etterpå viste Jonas meg kontoret. Jeg liker den nye jobben godt og gleder meg til neste uke. Ha en fin helg! Hilsen Olena' },
].filter((c) => !ONLY || ONLY.split(',').includes(c.name));

const { NestFactory } = createRequire(`${process.cwd()}/dist/src/main.js`)('@nestjs/core');
const { AppModule } = await at('app.module');
const { AiGateway } = await at('modules/gateway/application/ai-gateway');
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const gateway = app.get(AiGateway, { strict: false });
const context = { payer: { type: 'user', id: USER_ID }, actor: { userId: USER_ID, role: null }, surface: 'plan_104_check' };
const admitted = await gateway.admits('review_advisory', context.payer);
console.log('review_advisory', admitted.isOk ? 'may be asked' : JSON.stringify(admitted.error));

let credits = 0;
for (const c of CASES) {
  const subject = toDirectSubject(essay(c.text), 'ru');
  const build = (version) => directReviewRequest(version, subject, 'self_study', { catalog: CATALOG, tasks: TASKS });
  console.log(`\n── ${c.name} (expected: ${c.expect})`);
  if (PAID !== '1') {
    const request = build('review_direct@3');
    console.log(`   request: ${request.system.length + JSON.stringify(request.messages).length} characters`);
    if (SHOW === '1') console.log(request.system, '\n', request.messages[0].parts[0].text);
    continue;
  }
  let version = null;
  const call = await gateway.call('review_advisory', context, (bound) => build((version = bound)));
  credits += Number(call.recorded.credits);
  console.log(`   call ${call.recorded.callId}, ${version}, ${call.recorded.credits} credits`);
  if (call.routed.isFail) {
    console.log('   ✘', JSON.stringify(call.routed.error.error ?? { code: call.routed.error.kind }));
    continue;
  }
  const data = call.routed.value.result.output.data;
  const review = toDirectReview(data, subject.input, CATALOG);
  const [mark] = toSpeechTaskMarks(TASKS, data.tasks);
  console.log(`   ${mark?.result === c.expect ? '✔' : '✘'} task ${mark?.result}: ${mark?.reason}`);
  for (const r of review.items) console.log(`   ${r.aspect} «${r.fragment}» → «${r.suggestion}» [${r.atomRef?.atomId ?? '—'}] ${r.comment}`);
  console.log(`   mark ${review.marks?.[0]?.mark}, ${review.verdict.outcome}; ${review.summary}`);
}
if (PAID === '1') console.log(`\n${credits.toFixed(2)} credits`);
await app.close();
process.exit(0);
