// The review of a live answer (plan 104, К3) on known transcripts: no sound, one model call a case,
// through the real gate, binding and ledger, then through our filter of remarks.
//
//   docker exec -i -e RABBITMQ_URL= -e USER_ID=<payer> [-e PAID=1] [-e ONLY=clean-1,raad] [-e COURSE=<id>] \
//     infrastructure-ai-service-1 node --input-type=module - < infrastructure/scripts/plan-104-review-live.mjs
//
// Free by default: prints the size of every request and calls nobody (SHOW=1 prints the requests).
// PAID=1 asks the bound model: 10 cases, 3.5–10.5 credits (0.35–1.05 US cent) each, charged to USER_ID,
// who needs `ai.review_advisory` (Student+). An answer that cannot be used is not asked for again.
//
// clean-1…7 — the seven longest takes of correct Norwegian read aloud (§1.3): every remark on them is
//   false, and the bar is one in all seven. They carry what both recognizers misheard, as in life.
// planted — four errors that are there to be found.
// raad — a whole dialogue of the course; the second answer leaves out how it went (→ «partly»).
// off-task — the same dialogue, about a holiday (→ `returned`).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const at = (p) => import(pathToFileURL(`${process.cwd()}/dist/src/${p}.js`).href);
const speech = 'modules/capabilities/speech-review';
const { TWO_HEARINGS } = await at(`${speech}/domain/two-hearings.fixture`);
const { compareHearings } = await at(`${speech}/domain/compare-hearings`);
const { ruleOnRemark } = await at(`${speech}/domain/remark-filter`);
const { toSpeechReview, toSpeechReviewInput } = await at(`${speech}/domain/speech-review`);
const { speechReviewRequest, SPEECH_REVIEW_PROMPT_VERSIONS } = await at(`${speech}/prompts/prompts`);
const { AtomCatalogResolver } = await at('modules/capabilities/grammar-atoms/application/atom-catalog.resolver');

const { USER_ID, PAID, ONLY, SHOW, COURSE } = process.env;
if (!USER_ID) throw new Error('USER_ID is required');

const timed = (s) => (s ? s.split(' ').map((w) => {
  const [text, range] = w.split('@');
  const [startMs, endMs] = range.split('-').map(Number);
  return { text, startMs, endMs, confidence: null };
}) : []);
const typed = (text) => {
  const words = text.split(' ').map((t, i) => ({ text: t, startMs: i * 400, endMs: i * 400 + 300, confidence: null }));
  return compareHearings(words, words);
};
const prompt = (itemId, over) => ({ itemId, label: '', situation: '', partner: '', plan: [], imageCaption: '', example: '', teacherNote: '', assetId: '-', seconds: 20, ...over });
const LANG = {
  id: 'lang', name: 'Språk', desc: 'Faste uttrykk for å be om og gi råd; perfektum om det som er prøvd.', weight: 2,
  levels: ['Feilene gjør svarene vanskelige å forstå.', 'Ingen av de faste uttrykkene; gjennomgående feil i verbtid.', 'Ett fast uttrykk brukt riktig; enkelte feil i verbtid eller ordstilling.', 'To eller flere faste uttrykk og riktig perfektum; få andre feil.'],
};
const CONTENT = {
  id: 'content', name: 'Innhold', desc: 'Forklarer problemet, sier hva som er prøvd, ber om råd og gir et råd.', weight: 2,
  levels: ['Svarer ikke på replikkene.', 'Sier at noe er galt, men ikke hva; ber ikke om råd.', 'Forklarer problemet og ber om råd, men ett av svarene mangler innhold.', 'Konkret problem, hva som er prøvd, et tydelig spørsmål om råd og et nyttig råd til den nye.'],
};
const PLAIN = {
  id: 'lang', name: 'Språk', desc: 'Riktig verbtid og ordstilling.', weight: 2,
  levels: ['Feilene gjør svaret vanskelig å forstå.', 'Gjennomgående feil i verbtid og ordstilling.', 'Enkelte feil i verbtid eller ordstilling.', 'Riktig verbtid og ordstilling; få andre feil.'],
};
const subject = (mode, instruction, prompts, criteria, tasks = []) => ({ template: 'read_aloud', mode, targetLanguage: 'nb', instruction, ai: { on: true }, prompts, criteria, tasks, carriedItemIds: [] });

const about = (passage) =>
  passage.startsWith('Nei, fokuser') ? { mode: 'dialogue', instruction: 'En venn skriver CV. Gi råd.', partner: 'Skal jeg skrive alt jeg har gjort i CV-en, med lange beskrivelser?' }
    : passage.startsWith('Backend') ? { mode: 'monologue', instruction: 'Beskriv deg selv kort, som øverst i en CV.', partner: '' }
      : { mode: 'monologue', instruction: 'Presenter deg selv for en arbeidsgiver.', partner: '' };
const clean = TWO_HEARINGS.map((t) => ({ passage: t.passage, compared: compareHearings(timed(t.first), timed(t.second)) }))
  .filter(({ compared }) => compared.share >= 0.4)
  .sort((a, b) => b.compared.words.length - a.compared.words.length)
  .slice(0, 7)
  .map(({ passage, compared }, i) => {
    const { mode, instruction, partner } = about(passage);
    return { name: `clean-${i + 1}`, passage, subject: subject(mode, instruction, [prompt('p1', { partner })], [PLAIN]), heard: [compared] };
  });

const RAAD = [
  prompt('p1', { label: 'Problemet', situation: 'Du har jobbet i to timer med en test som feiler. Du går bort til Ingrid.', partner: 'Hei! Går det bra med testen?', example: 'Nei, jeg får det ikke til. Problemet er at testen feiler hver gang, og jeg har ikke kommet videre på to timer.' }),
  prompt('p2', { label: 'Hva du har prøvd', situation: 'Ingrid vil vite hva du har gjort.', partner: 'Hva har du prøvd så langt?', example: 'Jeg har startet maskinen på nytt, og jeg har lest dokumentasjonen. I går satte jeg også opp databasen på nytt, men det hjalp ikke.' }),
  prompt('p3', { label: 'Be om råd', situation: 'Ingrid har dårlig tid. Be om et råd, eller avtal å snakke sammen senere.', partner: 'Oi, jeg har et møte om fem minutter. Hva trenger du?', example: 'Har du noen tips til hva jeg kan prøve nå? Eller kan vi ta en prat etter møtet?' }),
  prompt('p4', { label: 'Gi råd', situation: 'Neste uke står en nyansatt fast og spør deg.', partner: 'Jeg kommer ikke inn på GitHub. Hva skal jeg gjøre?', example: 'Har du prøvd å logge ut og inn igjen? Hvis det ikke hjelper, anbefaler jeg deg å ta kontakt med Silje.' }),
];
const RAAD_TASKS = [
  { itemKey: 'p1', taskKey: 'be.raad', yes: 'Sier at det ikke går, og hva som er galt: hva som skjer, eller hva som ikke virker.', partly: 'Sier at det ikke går bra, men ikke hva problemet er.' },
  { itemKey: 'p2', taskKey: 'be.raad', yes: 'Forteller om minst to ting som er prøvd, eller om én ting og hvordan det gikk.', partly: 'Sier at noe er prøvd, men ikke hva, eller nevner én ting uten å si hvordan det gikk.' },
  { itemKey: 'p3', taskKey: 'be.raad', yes: 'Ber tydelig om et råd eller om en prat på et annet tidspunkt. Et kort spørsmål om tips er nok.', partly: 'Gjentar problemet eller sier bare at hjelp trengs.' },
];
const raad = (name, answers) => ({
  name,
  subject: subject('dialogue', 'Du står fast med en oppgave. Forklar problemet for Ingrid og be om råd. Til slutt er det du som gir råd.', RAAD, [CONTENT, LANG], RAAD_TASKS),
  heard: answers.map(typed),
  course: true,
});
const CASES = [
  ...clean,
  {
    name: 'planted',
    subject: subject('monologue', 'Fortell kort hva du har gjort med feilen, og hva du gjør nå.', [prompt('p1', {})], [PLAIN]),
    // Order after «i går»; «venter på»; «på grunn av» + clause; «ikke» in a subordinate clause.
    heard: [typed('i går jeg prøvde en ny versjon av programmet men det hjalp ikke nå venter jeg svar fra kunden på grunn av jeg må vite hva de ønsker hvis de svarer ikke i dag ringer jeg dem i morgen')],
  },
  raad('raad', [
    'nei dessverre testen feiler hver gang og jeg skjønner ikke hvorfor',
    'jeg har startet maskinen på nytt',
    'kan vi snakke sammen etter møtet jeg trenger noen gode råd',
    'har du prøvd å bytte passord hvis det ikke hjelper bør du kontakte it avdelingen',
  ]),
  raad('off-task', [
    'i sommer var jeg i spania med familien min',
    'vi badet hver dag og spiste mye god mat',
    'hotellet lå rett ved stranden',
    'jeg vil gjerne reise dit igjen neste år',
  ]),
].filter((c) => !ONLY || ONLY.split(',').includes(c.name));

const { NestFactory } = createRequire(`${process.cwd()}/dist/src/main.js`)('@nestjs/core');
const { AppModule } = await at('app.module');
const { AiGateway } = await at('modules/gateway/application/ai-gateway');
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const gateway = app.get(AiGateway, { strict: false });
const context = { payer: { type: 'user', id: USER_ID }, actor: { userId: USER_ID, role: null }, surface: 'plan_104_check' };
const admitted = await gateway.admits('speech_review', context.payer);
console.log('speech_review', admitted.isOk ? 'may be asked' : JSON.stringify(admitted.error));
const catalog = COURSE ? await app.get(AtomCatalogResolver, { strict: false }).forLearner({ userId: USER_ID, courseId: COURSE, language: 'ru' }) : [];
console.log(`grammar atoms the learner has reached: ${catalog.length}`);

let credits = 0, falseRemarks = 0, asked = 0;
for (const c of CASES) {
  const heard = c.subject.prompts.map((p, i) => ({ prompt: p, marked: c.heard[i].marked, words: c.heard[i].words }));
  const input = toSpeechReviewInput(c.subject, heard, { target: 'Norwegian Bokmål', comment: 'Russian' });
  const atoms = c.course ? catalog : [];
  console.log(`\n── ${c.name}${c.passage ? ` · ${c.passage}` : ''}`);
  heard.forEach((h) => console.log(`   ${h.prompt.itemId}: ${h.marked}`));
  if (PAID !== '1') {
    const request = speechReviewRequest(SPEECH_REVIEW_PROMPT_VERSIONS.at(-1), input, atoms);
    console.log(`   request: ${request.system.length + JSON.stringify(request.messages).length} characters`);
    if (SHOW === '1') console.log(request.system, '\n', request.messages[0].parts[0].text);
    continue;
  }
  const started = Date.now();
  let version = null;
  const call = await gateway.call('speech_review', context, (bound) => speechReviewRequest((version = bound), input, atoms));
  asked++;
  credits += Number(call.recorded.credits);
  console.log(`   call ${call.recorded.callId}, ${version}, ${call.recorded.credits} credits, ${Date.now() - started} ms`);
  if (call.routed.isFail) {
    const error = call.routed.error.error ?? { code: call.routed.error.kind };
    console.log('   ✘', JSON.stringify(error));
    // A key out of its daily calls answers every next case the same way: stop, run the rest with ONLY.
    if (error.code === 'rate_limited' || call.routed.error.kind === 'unavailable') {
      console.log(`stopped; left: ${CASES.slice(CASES.indexOf(c)).map((x) => x.name).join(',')}`);
      break;
    }
    continue;
  }
  const data = call.routed.value.result.output.data;
  console.log(`   raw ${JSON.stringify(data)}`);
  const { review, tally } = toSpeechReview(data, input, heard, atoms);
  for (const r of data.items) {
    const ruling = ruleOnRemark(r, input.answers[r.answer - 1].words, 'nb').kind;
    console.log(`   ${ruling === 'kept' ? '•' : `– dropped (${ruling})`} ${r.answer} ${r.aspect}: «${r.fragment}» → «${r.suggestion}» — ${r.comment}`);
  }
  if (c.passage) falseRemarks += tally.kept;
  for (const p of review.speech.prompts) console.log(`   ${p.itemId}: ${p.marks.map((m) => `${m.criterionId} ${m.mark} (${m.reason})`).join('; ')}`);
  for (const t of review.speech.speechMarks) console.log(`   task ${t.itemKey}: ${t.result} — ${t.reason}`);
  console.log(`   ${review.verdict.outcome}: ${review.summary}`);
}
if (PAID === '1') console.log(`\n${asked} calls, ${credits.toFixed(1)} credits; false remarks on correct texts: ${falseRemarks}`);
await app.close();
process.exit(0);
