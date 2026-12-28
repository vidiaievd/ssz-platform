/**
 * Seed — «Norsk på jobb — IT» (B1→B1+), leksjon by leksjon.
 *
 * Same tree as seed-norsk-b1.ts:
 *
 *   COURSE (levelSystem = CEFR, difficulty B1)
 *     └─ Level section per Leksjon
 *        └─ MODULE per text sub-lesson (Nye ord → Tekst → Øvelser)
 *        └─ closing "Grammatikk og øvelser" module per Leksjon
 *
 * Texts, word lists and grammar come from the Markdown course in
 * docs/courses/norsk_it/ (git-ignored). The exercises of a converted leksjon
 * live here: prisma/data/norsk-it/exercises.json is their source of truth,
 * written by prisma/tools/norsk_it_units.py, and the course's 04_oppgaver.md
 * is rendered from it. Only leksjoner listed in `levels` are seeded.
 *
 * Listening tasks borrow the narration of their sub-lesson (`audio.source:
 * 'lesson'`): the data names the lesson by `lessonKey`, resolved here to a
 * `lessonRef`, and the transcript is the narration script of the lesson body —
 * exactly what the synthesizer reads. The clip is found at read time, so a task
 * plays once the lesson is narrated (POST internal/courses/:id/narration, plan
 * 74). Re-seeding keeps a narration token already in the body. Dictations wait
 * for a clip with timecodes in exercises.pending.json, which is NOT read here.
 *
 * Grammar atoms (plan 96, step 10): grammar-atoms.json cuts each grammar rule into the
 * pieces a learner can know or not know on their own, and an exercise's `targets` name the
 * atoms it trains (FOCUS on the whole exercise, or on a gap of word_bank_gap_fill; CONTEXT
 * on free tasks of the text sub-lessons). Both are written by norsk_it_units.py; the seed
 * upserts the atoms by (rule, key), soft-deletes a rule's atoms the data no longer lists, and
 * rebuilds every seeded exercise's targets. An atom with `catalog` is linked to the
 * platform's grammar catalogue (plan 101) through the same writer as the API, so learners'
 * memory follows. On a stand with learners, learning and analytics must already be up:
 * they own the queues of the event.
 *
 * Every unit carries graded speaking (read_aloud) and an essay (writing_task,
 * mode essay), reviewed by a teacher through the review queue; the author
 * allows the AI stage on both, ai-service decides what a payer gets.
 *
 * Idempotent: ids are uuid v5 in a namespace of their own; writes upsert and
 * version item/section lists are rebuilt on every run.
 *
 * Two editions (see EDITIONS): the trial school's copy by default, the
 * publisher's public copy with NORSK_IT_EDITION=publisher.
 *
 * Run from services/content-service:
 *   npx tsx prisma/seed-norsk-it.ts
 *   NORSK_IT_EDITION=publisher npx tsx prisma/seed-norsk-it.ts
 *
 * Requires the exercise templates from prisma/seed.ts and the grammar catalogue from
 * prisma/seed-grammar-catalog.ts.
 */
import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient, Prisma } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { v5 as uuidv5 } from 'uuid';
import { keepNarration, resolveLessonAudio } from './lesson-audio.js';
import { linkModulesToCanDo, type ModuleLink } from './can-do-links.js';
import {
  linkPracticedAtoms,
  surfacesOf,
  type CandidateWord,
  type ExerciseCandidates,
} from './atom-links.js';
import { linkExercisesToTexts } from './text-links.js';
import { planSpeechTargets, type SpeechTaskDef } from './speech-task-targets.js';
import type { SpeechCriteria } from '../src/modules/exercise/domain/value-objects/atom-type.vo.js';
import { writeCatalogLink } from '../src/modules/grammar-rule/infrastructure/persistence/catalog-link.writer.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` }),
});

// ─── Edition: which school the copy is seeded into ──────────────────────────
// The same course lives in two schools (plan 91 §1, step 1.1a):
//   school    — the trial school, school_private, free within the school (default);
//   publisher — the publisher, public; its first leksjon is public_free, the rest
//               public_paid.
// Each edition has a namespace of its own, so the copies share no ids, and a slug
// prefix of its own (slugs are unique across the catalogue). Pick with
// NORSK_IT_EDITION=publisher; the default leaves the trial copy as it always was.
type Visibility = 'SCHOOL_PRIVATE' | 'PUBLIC';
type AccessTier = 'FREE_WITHIN_SCHOOL' | 'PUBLIC_FREE' | 'PUBLIC_PAID';

interface Edition {
  namespace: string;
  teacherId: string;
  schoolId: string;
  slug: string;
  visibility: Visibility;
  /** Tier of the course container: the one learning checks on enrolment. */
  courseTier: AccessTier;
  /** Tier of a module, by its leksjon number. */
  moduleTier: (leksjon: number) => AccessTier;
}

const EDITIONS: Record<string, Edition> = {
  // Same demo actors as the A2 seed so the course sits in the same demo school.
  school: {
    namespace: '5b8d3e61-7a2c-4f19-b6e4-0c9a1f3d7e28',
    teacherId: '0b2f2404-854a-4ea5-9d33-816db353983f',
    schoolId: 'f3ced490-5f8b-4d04-bd05-45ab1a101ff8',
    slug: 'norsk-it',
    visibility: 'SCHOOL_PRIVATE',
    courseTier: 'FREE_WITHIN_SCHOOL',
    moduleTier: () => 'FREE_WITHIN_SCHOOL',
  },
  // Nordic school on dev, its owner as the author.
  publisher: {
    namespace: 'c4e7a912-3b5d-4f86-9e21-7d0b6a8f5c34',
    teacherId: 'e666a7db-d171-403a-8018-119b94656b31',
    schoolId: 'fc111d07-e0e5-42b1-9b8b-a1e011580c1d',
    slug: 'norsk-pa-jobb-it',
    visibility: 'PUBLIC',
    // The course itself stays public_free: learning refuses every enrolment in a
    // public_paid course until a paid plan grants it (plan 91, phase 3, step 1).
    // The module tiers mark what that plan will open; today nothing reads them.
    courseTier: 'PUBLIC_FREE',
    moduleTier: (leksjon) => (leksjon === 1 ? 'PUBLIC_FREE' : 'PUBLIC_PAID'),
  },
};

const EDITION_NAME = process.env.NORSK_IT_EDITION ?? 'school';
const EDITION = EDITIONS[EDITION_NAME];
if (EDITION === undefined) {
  throw new Error(`NORSK_IT_EDITION=${EDITION_NAME}: expected ${Object.keys(EDITIONS).join(' or ')}`);
}

// ─── Deterministic id helper ────────────────────────────────────────────────
// Distinct namespace from the A2 and B1 seeds so the courses never share ids.
const NAMESPACE = EDITION.namespace;
const id = (kind: string, key: string): string => uuidv5(`${kind}:${key}`, NAMESPACE);

const TEACHER_ID = EDITION.teacherId;
const SCHOOL_ID = EDITION.schoolId;
const SLUG = EDITION.slug;

const TARGET_LANG = 'nb'; // Norwegian Bokmål
const EXPLANATION_LANG = 'ru';
const LEVEL = 'B1' as const;
const VISIBILITY = EDITION.visibility;
const ACCESS_TIER = EDITION.courseTier;

const DATA_DIR = join(process.cwd(), 'prisma', 'data', 'norsk-it');

// Lesson/grammar bodies: use the authored file when present, else a placeholder.
// This lets the skeleton run before any content file exists (stage 1) and pick
// up real content automatically as it is authored (stage 2+).
const readBody = (subdir: string, key: string, placeholderTitle: string): string => {
  const path = join(DATA_DIR, subdir, `${key}.md`);
  if (existsSync(path)) return readFileSync(path, 'utf-8');
  return `# ${placeholderTitle}\n\n*Innhold kommer snart.*\n`;
};

// ─── Structured content (vocab + exercises), authored per leksjon ────────────
// These JSON files hold only the leksjoner that have been filled in; keys absent
// from them simply don't get a "Nye ord" / "Øvelser" section (the leksjon stays
// a text/grammar skeleton until authored). Missing files → empty maps.
interface VocabWord {
  word: string;
  partOfSpeech: string;
  translation: string;
  grammaticalProperties?: Record<string, unknown>;
}
interface VocabSection {
  title: string;
  words: VocabWord[];
}
interface ExerciseTargetDef {
  /** `<grammar rule key>:<atom key>`, e.g. `1:polite-modal`. */
  atom: string;
  role: 'focus' | 'context';
  /** The gap (`s1#2`) for a target on one item; absent for the whole exercise. */
  item?: string;
}
/**
 * The same for a word-list entry: an expression the exercise trains without spelling it as the
 * list does, or one whose gap should be rated on its own rather than by the whole attempt.
 */
interface ExerciseWordTargetDef {
  /** `<vocab key>:<entry>`, e.g. `4B:mener du at …?`. */
  word: string;
  role: 'focus' | 'context';
  item?: string;
}
interface ExerciseDef {
  key: string;
  template: string;
  instruction: string;
  hint?: string;
  content: Prisma.InputJsonValue;
  expectedAnswers: Prisma.InputJsonValue;
  targets?: ExerciseTargetDef[];
  wordTargets?: ExerciseWordTargetDef[];
  /** What the learner does with the language in a free task (`fortelle.kompetanse`, plan 103). */
  speechTasks?: SpeechTaskDef[];
}
interface GrammarAtomDef {
  key: string;
  title: string;
  track: 'GRAMMAR' | 'LEXIS';
  description: string;
  /** Catalogue key the atom counts for (plan 101). Absent on `LEXIS`. */
  catalog?: string;
}

const readJson = <T>(file: string): T => {
  const path = join(DATA_DIR, file);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf-8')) as T) : ({} as T);
};
const vocab = readJson<Record<string, VocabSection>>('vocab.json');
const exercises = readJson<Record<string, ExerciseDef[]>>('exercises.json');
const grammarAtoms = readJson<Record<string, GrammarAtomDef[]>>('grammar-atoms.json');

// Text annotations (spec 16 lesson_text_spans), keyed per text sub-lesson.
// `phrase` is matched against the lesson body with flexible whitespace, so it
// can be written as one line even where the body wraps it.
interface SpanDef {
  kind: 'grammar' | 'chunk';
  /** Grammar-rule key (`1`, `4b`…) for kind `grammar`; absent for `chunk`. */
  grammarKey?: string;
  phrase: string;
  /** 1-based, when the phrase occurs more than once in its paragraph. Default 1. */
  occurrence?: number;
  note?: string;
}
const spans = readJson<Record<string, SpanDef[]>>('spans.json');

// ─── Lesson & grammar metadata ──────────────────────────────────────────────
interface Meta {
  title: string;
  titleEn: string;
  description: string;
}

// One entry per text sub-lesson (A/B/C + "D — Les og lytt") across all leksjoner.
const lessonMeta: Record<string, Meta> = {
  // Leksjon 1 — Å søke jobb i IT-bransjen
  '1A': { title: '1A — Stillingsannonsen', titleEn: '1A — The job advert', description: 'En stillingsannonse for en backend-utvikler, og et råd fra en venn.' },
  '1B': { title: '1B — CV og søknad på norsk', titleEn: '1B — CV and application in Norwegian', description: 'Hvordan en norsk CV og et søknadsbrev ser ut.' },
  '1C': { title: '1C — Jobbintervjuet', titleEn: '1C — The job interview', description: 'Dialog: et jobbintervju hos Nordly Tech.' },
  '1D': { title: '1D — Tilbudet og lønnsforhandlingen', titleEn: '1D — The offer and the salary negotiation', description: 'Jobbtilbud på e-post og en høflig lønnsforhandling.' },
  // Leksjon 2 — Første uker på jobb
  '2A': { title: '2A — Onboarding-programmet', titleEn: '2A — The onboarding programme', description: 'E-post med programmet for den første uka, og den første arbeidsdagen.' },
  '2B': { title: '2B — Å bli kjent med teamet', titleEn: '2B — Getting to know the team', description: 'Lunsj med teamet og hvordan det er organisert.' },
  '2C': { title: '2C — Kontorkultur og forventninger', titleEn: '2C — Office culture and expectations', description: 'Uskrevne regler: klesstil, møter og tillit — og å be om hjelp i tide.' },
  '2D': { title: '2D — Prøvetiden og den første tilbakemeldingen', titleEn: '2D — The trial period and the first feedback', description: 'Dialog: oppfølgingsmøte etter tre uker.' },
  // Leksjon 3 — Prosjektledelse og metodikk
  '3A': { title: '3A — Smidig eller foss?', titleEn: '3A — Agile or waterfall?', description: 'Scrum, Kanban og fossefallsmetoden — når passer hva, og hvorfor.' },
  '3B': { title: '3B — Roller i prosjektet', titleEn: '3B — Roles in the project', description: 'Scrum Master, produkteier og utviklingsteam.' },
  '3C': { title: '3C — Den daglige standupen', titleEn: '3C — The daily stand-up', description: 'Dialog: en standup med status og blokkeringer.' },
  '3D': { title: '3D — Sprint-planlegging og retrospektiv', titleEn: '3D — Sprint planning and retrospective', description: 'Planlegging av en sprint, og et notat fra retrospektivet etter den.' },
  // Leksjon 4 — Prosjektets stadier
  '4A': { title: '4A — Idé og behovsanalyse', titleEn: '4A — Idea and needs analysis', description: 'En ny kunde tar kontakt, og teamet undersøker problemet før de foreslår en løsning.' },
  '4B': { title: '4B — Kravspesifikasjonen', titleEn: '4B — The requirements specification', description: 'Dialog: brukerhistorier og akseptansekriterier for den nye funksjonen.' },
  '4C': { title: '4C — Utvikling og testing', titleEn: '4C — Development and testing', description: 'Funksjonen bygges og testes, og testeren finner ett unntak.' },
  '4D': { title: '4D — Lansering, drift og videreutvikling', titleEn: '4D — Launch, operations and further development', description: 'Utrulling til en liten andel av brukerne, overvåkning og de første tallene.' },
  // Leksjon 5 — Utvikling og kodearbeid
  '5A': { title: '5A — Git og versjonskontroll', titleEn: '5A — Git and version control', description: 'En egen gren, små commits og meldinger som sier hvorfor.' },
  '5B': { title: '5B — Code review', titleEn: '5B — Code review', description: 'Kommentarer til den første store pull requesten, og hvordan man svarer på dem.' },
  '5C': { title: '5C — Teknisk dokumentasjon', titleEn: '5C — Technical documentation', description: 'Beskrivelsen av søke-API-et, og innspill fra teamet.' },
  '5D': { title: '5D — Automatisering og testing', titleEn: '5D — Automation and testing', description: 'Dialog: automatiske tester, kontinuerlig integrasjon og en idé til en ny test.' },
  // Leksjon 6 — Møter på norsk
  '6A': { title: '6A — Å innkalle til møte', titleEn: '6A — Calling a meeting', description: 'Taras innkaller til sitt første møte og sender forslagene på forhånd.' },
  '6B': { title: '6B — Å delta og ta ordet', titleEn: '6B — Taking part and taking the floor', description: 'Dialog: å ta ordet, avbryte høflig og komme tilbake til saken.' },
  '6C': { title: '6C — Uenighet og kompromiss', titleEn: '6C — Disagreement and compromise', description: 'Dialog: to kolleger er uenige om menyen, og teamet finner en løsning for begge.' },
  '6D': { title: '6D — Referat og oppfølgingspunkter', titleEn: '6D — Minutes and action points', description: 'Et kort referat: hva som ble bestemt, hvorfor, og hvem som gjør hva.' },
  // Leksjon 7 — Feilsøking og brukerstøtte
  '7A': { title: '7A — Feilrapporten', titleEn: '7A — The bug report', description: 'Taras har support-vakt og får sin første feilrapport fra en kunde.' },
  '7B': { title: '7B — Dialog med brukeren', titleEn: '7B — Talking to the user', description: 'Telefonsamtale: Ola trenger en løsning før klokka to, og Taras holder ham oppdatert.' },
  '7C': { title: '7C — Prioritering og eskalering', titleEn: '7C — Prioritising and escalating', description: 'Dialog: feilen er større enn de først trodde, og Silje gjør saken kritisk.' },
  '7D': { title: '7D — Incident-rapport og rotårsaksanalyse', titleEn: '7D — Incident report and root cause analysis', description: 'Rapporten etter saken: hva som skjedde, hvorfor, og hva teamet skal gjøre annerledes.' },
  // Leksjon 8 — Design og brukeropplevelse
  '8A': { title: '8A — Brukervennlighet', titleEn: '8A — Usability', description: 'Den nye UX-designeren Maja forteller hva som gjør et system brukervennlig, og hvordan man tester det.' },
  '8B': { title: '8B — Universell utforming', titleEn: '8B — Accessibility', description: 'Dialog: alle skal kunne bruke nettbutikken, og teamet oppdager et problem med røde og grønne prikker.' },
  '8C': { title: '8C — Tilbakemelding fra brukertesting', titleEn: '8C — Feedback from user testing', description: 'En kort rapport fra en brukertest, og samtalen om hva teamet bør gjøre med den.' },
  '8D': { title: '8D — Designdiskusjon med produkteieren', titleEn: '8D — A design discussion with the product owner', description: 'Dialog: teamet veier brukerverdi opp mot kostnad og finner en enklere løsning.' },
  '9A': { title: '9A — E-post: formelt og uformelt', titleEn: '9A — E-mail: formal and informal', description: 'Taras skriver sin første e-post til en ekstern leverandør, og Ingrid viser hvordan hun skriver til sjefen.' },
  '9B': { title: '9B — Slack-språk og forkortelser', titleEn: '9B — Slack language and abbreviations', description: 'En melding full av forkortelser, og samtalen om når det er nok å svare med en emoji.' },
  '9C': { title: '9C — Å si nei og være uenig høflig', titleEn: '9C — Saying no and disagreeing politely', description: 'Dialog: Taras sier nei til en oppgave og er uenig i et forslag — uten å være uhøflig.' },
  '9D': { title: '9D — Small talk ved kaffemaskinen', titleEn: '9D — Small talk at the coffee machine', description: 'Dialog: fredagsprat om helgen, hytter og hvorfor det ikke er bortkastet tid.' },
  '10A': { title: '10A — Statusrapporten til ledelsen', titleEn: '10A — The status report to management', description: 'Taras skriver en statusrapport på én side og lærer at et tall må forklares.' },
  '10B': { title: '10B — Å presentere prosjektet', titleEn: '10B — Presenting the project', description: 'Taras legger fram resultatene for ledelsen, svarer på spørsmål underveis og forteller hva som er vanskelig.' },
  '10C': { title: '10C — Data og tall på norsk', titleEn: '10C — Data and figures in Norwegian', description: 'Dialog: prosent, brøk og gjennomsnitt — og et estimat som ikke er helt sikkert.' },
  '10D': { title: '10D — Spørsmål og svar etter presentasjonen', titleEn: '10D — Questions and answers after the presentation', description: 'Dialog: ledelsen spør om forsinkelsen, og Taras må velge mellom en ny utvikler og mer tid.' },
  '11A': { title: '11A — Arbeidskontrakt og rettigheter', titleEn: '11A — Employment contract and rights', description: 'Dialog: Taras og Erik leser arbeidskontrakten og finner noe som både Taras og Silje har glemt.' },
  '11B': { title: '11B — Ferie, sykmelding og fri', titleEn: '11B — Holiday, sick leave and time off', description: 'Taras blir syk: meldingen til lederen, et brev fra Nav og reglene for ferie.' },
  '11C': { title: '11C — Fagforening og medarbeidersamtale', titleEn: '11C — Trade union and performance review', description: 'Berit forteller hva en fagforening gjør, og Taras tar opp lønnen med Silje.' },
  '11D': { title: '11D — Lønn, skatt og «flat struktur» i praksis', titleEn: '11D — Pay, tax and “flat structure” in practice', description: 'Dialog: skattemeldingen, hvor mye man betaler i skatt, og hvem som kan se hva du tjener.' },
  '12A': { title: '12A — Lunsj: small talk-emner og tabu', titleEn: '12A — Lunch: small talk and taboos', description: 'Dialog: Taras spør en kollega om ekteskap og lønn. Det går ikke så bra, men så begynner de å snakke om brød.' },
  '12B': { title: '12B — 17. mai og dugnad på jobben', titleEn: '12B — 17 May and “dugnad” at work', description: 'De ansatte maler og rydder sammen, og Taras skriver om sitt første 17. mai i sentrum.' },
  '12C': { title: '12C — Karriereutvikling og videre vekst', titleEn: '12C — Career development and further growth', description: 'Dialog: Taras har vært ett år i firmaet og snakker med Silje om hva han vil videre med.' },
  '12D': { title: '12D — Julebord', titleEn: '12D — The Christmas party', description: 'Invitasjonen til julebord, en kveld med god mat, og Taras hjelper en ny kollega i gang med praten.' },
  '13A': { title: '13A — Skytjenester og infrastruktur', titleEn: '13A — Cloud services and infrastructure', description: 'Dialog: Taras begynner i plattformteamet. Anders forteller om serverne i kjelleren og forklarer hva skyen er.' },
  '13B': { title: '13B — Containere og orkestrering', titleEn: '13B — Containers and orchestration', description: 'En tjeneste virker lokalt, men ikke i testmiljøet, og Taras forklarer Sofia hva en container er.' },
  '13C': { title: '13C — Overvåkning og drift', titleEn: '13C — Monitoring and operations', description: 'Taras har vakt den natten nettbutikken bryter sammen: reglene for vakt, en nyhet i avisen og samtalen dagen etter.' },
  '13D': { title: '13D — Infrastruktur som kode og distribusjon', titleEn: '13D — Infrastructure as code and deployment', description: 'Dialog: Teamet finner ut hva som gikk galt, og blir enige om en ny måte å jobbe på.' },
  '14A': { title: '14A — KI som verktøy i utviklingsarbeidet', titleEn: '14A — AI as a tool in development', description: 'Dialog: KI-assistenten skriver en ny innlogging for Taras før lunsj, og Ingrid finner en feil som alle testene har godkjent.' },
  '14B': { title: '14B — Retningslinjer for bruk av KI', titleEn: '14B — Guidelines for using AI', description: 'Sofia vil lime inn kundelisten i et gratis verktøy, og Silje skriver nye, korte regler for bruk av KI.' },
  '14C': { title: '14C — KI i produktet: muligheter og bekymringer', titleEn: '14C — AI in the product: opportunities and concerns', description: 'Dialog: Fjordhandel vil ha den mest avanserte modellen, og teamet veier fordeler og ulemper.' },
  '14D': { title: '14D — Lunsjsamtalen: KI og framtida', titleEn: '14D — Lunch talk: AI and the future', description: 'Dialog: Den siste fredagen i juni snakker kollegene om hva KI betyr for jobben deres, og Taras får en ny oppgave.' },
};

const grammarMeta: Record<
  string,
  { title: string; titleEn: string; topic: string; subtopic: string; summary: string }
> = {
  '1': { title: 'Formelt og uformelt register. Høflige uttrykk', titleEn: 'Formal and informal register. Polite phrases', topic: 'MOOD', subtopic: 'Høflighet', summary: 'Вежливые формы: kunne/ville вместо kan/vil, «jeg lurte på om», «jeg håpet på», смягчение отказа и несогласия.' },
  '1b': { title: 'Infinitiv og «at»: uten å, å ikke, hva jeg skal, takk for at', titleEn: 'The infinitive and «at»: uten å, å ikke, hva jeg skal, takk for at', topic: 'OTHER', subtopic: 'Infinitiv', summary: 'Предлог + å + инфинитив (то же лицо) или предлог + at + предложение (другое лицо). Å + инфинитив в начале фразы, место ikke при инфинитиве, «hva jeg skal» вместо «hva å».' },
  '1c': { title: 'Ord og verb: personer på -er, og verb med opp, ned, gjennom og ja', titleEn: 'Words and verbs: people in -er, and verbs with opp, ned, gjennom and ja', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Люди на -er от глаголов: utvikler, søker, leder, arbeidsgiver — и их формы (utviklere, utviklerne). Глаголы с частицей: lære opp, stoppe opp, møte opp, korte ned, lese gjennom, takke ja.' },
  '2': { title: 'Perfektum: erfaring og resultat så langt', titleEn: 'Present perfect: experience and results so far', topic: 'TENSES', subtopic: 'Perfektum og preteritum', summary: 'Perfektum для итога «на сегодня» (så langt, til nå, allerede) против preteritum для определённого времени в прошлом.' },
  '2b': { title: 'Tid: hadde gjort, er kommet, Dette var bra!, på to dager', titleEn: 'Time: hadde gjort, er kommet, Dette var bra!, på to dager', topic: 'TENSES', subtopic: 'Tid', summary: 'Hadde + причастие о том, что было раньше; etter at и før; er kommet наряду с har kommet; preteritum как реакция на впечатление; предлоги времени: i, på (с ikke и «за сколько»), for … siden, om.' },
  '2c': { title: 'Ord og verb: ord på u-, og verb med opp, ut, av, fast og ifra', titleEn: 'Words and verbs: words with u-, and verbs with opp, ut, av, fast and ifra', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Приставка u- со значением «не»: uformell, uskreven, uenighet — и формы этих слов. Глаголы с частицей: sette opp, si ifra, stå fast, finne ut, ta på seg, slappe av.' },
  '3': { title: 'Passiv i prosess- og prosjektspråk', titleEn: 'The passive in process and project language', topic: 'VOICE', subtopic: 'Passiv', summary: 's-пассив для правил и рутины, bli-пассив для конкретного события, модальный глагол + s-пассив, деятель с «av». Результат: er planlagt (уже готово) против blir planlagt (делается).' },
  '3c': { title: 'Ord og verb: planlegging, blokkering, og verb med av, opp, inn og på', titleEn: 'Words and verbs: planlegging, blokkering, and verbs with av, opp, inn and på', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Существительные на -ing от глаголов: planlegging, endring, testing — и их формы; почему нельзя «jeg er testing». Глаголы с частицей: sette av, sette seg inn i, dukke opp, følge opp, se tilbake på, kjøre på.' },
  '4': { title: 'Ordbygning: verb → substantiv → adjektiv og person', titleEn: 'Word formation: verb → noun → adjective and person', topic: 'NOUNS', subtopic: 'Ordbygning', summary: 'Существительные от глаголов: -ing / -ning (процесс или результат), -er (человек). Причастие как прилагательное и его согласование.' },
  '4b': { title: 'Formål og følge: for å, for at, slik at, så … at', titleEn: 'Purpose and result: for å, for at, slik at, så … at', topic: 'CONJUNCTIONS', subtopic: 'Formål og følge', summary: 'Цель: for å + инфинитив (то же лицо), for at + предложение (другое лицо). Следствие: slik at и så + прилагательное + at. Место ikke в этих предложениях.' },
  '4c': { title: 'Ord og verb: sammensatte ord, og verb med ut, til, med og opp', titleEn: 'Words and verbs: compounds, and verbs with ut, til, med and opp', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Сложные слова пишутся слитно; когда нужна соединительная -s-; глаголы с частицей: rulle ut, legge til, koble til, finne ut, følge med på, følge opp.' },
  '5': { title: 'Nominalisering og upersonlige konstruksjoner (man/en)', titleEn: 'Nominalisation and impersonal constructions (man/en)', topic: 'NOUNS', subtopic: 'Nominalisering', summary: 'Существительное вместо глагола в техническом стиле: testing av koden, dokumentasjonen av API-et. Безличное man: только подлежащее; в роли дополнения — en, принадлежность — sin / si / sitt / sine. Когда vi, а когда man.' },
  '5b': { title: 'Årsak og ordstilling: fordi, siden, for, på grunn av, jo … desto, slå den sammen', titleEn: 'Cause and word order: fordi, siden, for, på grunn av, jo … desto, slå den sammen', topic: 'CONJUNCTIONS', subtopic: 'Årsak', summary: 'Причина: fordi, siden, ettersom + предложение, for + главное предложение, på grunn av + существительное; selv om и til tross for. «Чем … тем»: jo … desto. Gjøre koden bedre: прилагательное после дополнения. Местоимение между глаголом и частицей: slå den sammen.' },
  '5c': { title: 'Ord og verb: begrensning, beskrivelse, dokumentasjon, og verb med sammen, opp og inn', titleEn: 'Words and verbs: begrensning, beskrivelse, dokumentasjon, and verbs with sammen, opp and inn', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Существительные от глаголов на -ning, -else, -sjon: begrensning, beskrivelse, dokumentasjon — все рода en. Глаголы с частицей: slå sammen, dele opp, sende inn, se over, fange opp, bygge videre på.' },
  '6': { title: 'Indirekte tale i møtereferat', titleEn: 'Reported speech in meeting minutes', topic: 'CONJUNCTIONS', subtopic: 'Indirekte tale', summary: 'Косвенная речь: at (утверждение), om (вопрос «да / нет») или вопросительное слово; подлежащее перед глаголом. Mente, foreslo, understreket. Сдвиг времён после sa: er → var, har testet → hadde testet, må → måtte. Решение и пункты протокола — кратко и безлично.' },
  '6b': { title: 'Fortelle videre: dagen etter, ba ham om å, hvem som', titleEn: 'Passing it on: dagen etter, ba ham om å, hvem som', topic: 'CONJUNCTIONS', subtopic: 'Indirekte tale', summary: 'Пересказ: jeg → han / hun, i morgen → dagen etter, i går → dagen før. Просьба: ba + человек + om å + инфинитив. Hvem som, hva som, когда вопросительное слово — подлежащее придаточного.' },
  '6c': { title: 'Ord og verb: følge opp → en oppfølging, og verb med opp, imot, med, videre og tilbake', titleEn: 'Words and verbs: følge opp → en oppfølging, and verbs with opp, imot, med, videre and tilbake', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Существительные от глаголов с частицей: частица встаёт вперёд — oppfølging, gjennomgang, innkalling. Глаголы: ta opp, ta imot, ta med, gå videre med, komme tilbake til; место den / det / dem.' },
  '7': { title: 'Betingelser i feilrapporter: hvis, når, da, dersom', titleEn: 'Conditions in bug reports: hvis, når, da, dersom', topic: 'CONJUNCTIONS', subtopic: 'Betingelse', summary: 'Hvis + настоящее время, также о будущем; dersom — то же самое, чаще на письме. Когда: da — один раз в прошлом, når — каждый раз и в будущем. Придаточное впереди — сразу после запятой глагол: Hvis produktet har rabatt, kommer det en feilmelding.' },
  '7b': { title: 'Hvis jeg var deg, hvis vi hadde testet, med mindre', titleEn: 'Hvis jeg var deg, hvis vi hadde testet, med mindre', topic: 'MOOD', subtopic: 'Betingelse', summary: 'Воображаемое условие: hvis jeg var … ville jeg + инфинитив. Поздно менять: hvis vi hadde testet … ville vi ha sett. Условие без hvis: Er du i tvil, …. Hvis …, så + глагол. Med mindre — «если только не», så lenge — «при условии что», i tilfelle — «на случай если».' },
  '7c': { title: 'Ord og verb: feilmelding, misforstå, og verb med på, inn, av, fra og videre', titleEn: 'Words and verbs: feilmelding, misforstå, and verbs with på, inn, av, fra and videre', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Feil- — «об ошибке»: feilmelding, feilrapport; mis- — «неправильно, плохо»: misforstå, misfornøyd, mistanke. Глаголы: bytte på, si videre, koble inn, ta seg av, melde fra; место den / det / dem.' },
  '8': { title: 'Enklere, mest intuitiv, like bra som: å sammenligne løsninger', titleEn: 'Enklere, mest intuitiv, like bra som: comparing solutions', topic: 'ADJECTIVES', subtopic: 'Gradbøying', summary: 'Короткие прилагательные: enklere, enklest; длинные: mer intuitiv, mest intuitiv; особые: bedre, større, flere. Разное — raskere enn, одинаковое — like raskt som. Mye bedre, но veldig bra. После den / det / de превосходная степень с -e: den enkleste endringen.' },
  '8b': { title: 'Stor nok til å, få noen til å, burde ha testet, skulle ønske', titleEn: 'Stor nok til å, få noen til å, burde ha testet, skulle ønske', topic: 'MOOD', subtopic: 'Vurdering og ønske', summary: 'Достаточно или слишком: stor nok til å, for varm til å; другое лицо — til at. Få noen til å — заставить, побудить. Не сделали вовремя: burde ha + причастие. Желание: jeg skulle ønske vi hadde …, bare vi hadde …!' },
  '8c': { title: 'Ord og verb: brukervennlig, brukervennlighet, og verb med inn, opp og på', titleEn: 'Words and verbs: brukervennlig, brukervennlighet, and verbs with inn, opp and på', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: '-vennlig — «удобный, хороший для»: brukervennlig, miljøvennlig; -het — существительное от прилагательного, род en: tilgjengelighet, sikkerhet. Глаголы: legge inn, lese opp, fange opp, gi opp, komme på.' },
  '9': { title: 'Nettopp, nja, ja vel: å vise at du lytter, og å være uenig', titleEn: 'Nettopp, nja, ja vel: showing that you listen, and disagreeing', topic: 'MOOD', subtopic: 'Samtale', summary: 'Реакции: skjønner, akkurat — понимаю; nettopp — согласен; jaha — вот как; nja — не совсем. Короткий ответ: Ja, det gjør jeg; Nei, det er jeg ikke; после вопроса с ikke — jo. Enig med — с человеком, enig i — с мыслью. Мягкое несогласие. Маленькие слова jo и nok.' },
  '9b': { title: 'Jeg forstår det ikke, ikke alle, For en uke!, vi ses', titleEn: 'Jeg forstår det ikke, ikke alle, For en uke!, vi ses', topic: 'WORD_ORDER', subtopic: 'Plassen til «ikke»', summary: 'Один глагол — местоимение перед ikke: jeg forstår det ikke; два глагола — в конце: jeg har ikke lest den. I dag er jeg ikke her. Ikke alle — «не все», ikke bare … men også, heller ikke — «тоже не». Восклицания: for en uke!, så fint du snakker! Vi møtes, vi ses, vi snakkes — «друг с другом».' },
  '9c': { title: 'Ord og verb: høflig, uhøflig, høflighet, og verb med ut, etter, av, inn og på', titleEn: 'Words and verbs: høflig, uhøflig, høflighet, and verbs with ut, etter, av, inn and på', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: '-lig делает прилагательное: vennlig, daglig, skriftlig — без -t в среднем роде; u- — противоположное: uhøflig, utydelig; -het — существительное рода en: høflighet. Глаголы: se etter, ta ut, ta på seg, koble av, blande seg inn i.' },
  '10': { title: 'Derfor, dermed, imidlertid: å binde sammen setninger', titleEn: 'Derfor, dermed, imidlertid: linking sentences', topic: 'WORD_ORDER', subtopic: 'Bindeord', summary: 'Derfor — «по этой причине», dermed — «и тем самым», dessuten — «кроме того», likevel — «всё-таки»: после них сразу глагол — derfor må vi vente. После og, men, for и så — сначала подлежащее. Imidlertid — письменное «однако», стоит на месте ikke. Фразы выступления: jeg skal si litt om, la meg begynne med, da går vi over til, for å oppsummere.' },
  '10b': { title: 'Komma, enten … eller, en tredjedel', titleEn: 'Commas, enten … eller, en tredjedel', topic: 'CONJUNCTIONS', subtopic: 'Komma, par og brøk', summary: 'Запятая — между предложениями с разными подлежащими, перед men и после придаточного в начале; перед at, om и fordi её обычно нет. Både … og — оба, enten … eller — один из двух, verken … eller — ни один, без ikke. Дроби: halvparten, en tredjedel, to femdeler, halvannen uke; 22,5 — komma.' },
  '10c': { title: 'Ord og verb: meningsfull, meningsløs, månedlig, og verb med fram, gjennom, ned, over og om', titleEn: 'Words and verbs: meningsfull, meningsløs, månedlig, and verbs with fram, gjennom, ned, over and om', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: '-full — «с этим», -løs — «без этого»: verdifull, meningsløs; -lig о времени и числах: ukentlig, månedlig, årlig, gjennomsnittlig — без -t в среднем роде. Глаголы: legge fram, se gjennom, gå ned med / til, gå over til, tenke seg om.' },
  '11': { title: 'Har rett til, skal, må ikke, trenger ikke: rettigheter og plikter', titleEn: 'Har rett til, skal, må ikke, trenger ikke: rights and duties', topic: 'VERBS', subtopic: 'Rettigheter og plikter', summary: 'Ha rett til и ha krav på — «иметь право», ha lov til — «разрешено», ha plikt til — «обязан»; ha rett i — «быть правым». Skal — так решено, må — нужно, må ikke — нельзя, trenger ikke å — не обязательно. Извинение: jeg beklager at jeg ikke har …; ответ — det gjør ingenting. На er det i orden at …? отвечают ja, det går fint.' },
  '11b': { title: 'Ingen har sagt noe, de ansatte, den som, det som, når som helst', titleEn: 'Ingen har sagt noe, de ansatte, den som, det som, når som helst', topic: 'PRONOUNS', subtopic: 'Hvem og hva', summary: 'Один глагол — ingen или ikke noen, два глагола — только ikke … noen: jeg har ikke møtt noen. Прилагательное без существительного: de ansatte, det viktigste. О людях — den som, de som; о вещах — det som, alt som; не hvem и не hva. Som helst — «угодно»: når som helst, hvem som helst.' },
  '11c': { title: 'Ord og verb: arbeidsgiver, arbeidstaker, nødvendigvis, og verb med opp, inn og galt', titleEn: 'Words and verbs: arbeidsgiver, arbeidstaker, nødvendigvis, and verbs with opp, inn and galt', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: '-giver — тот, кто даёт: arbeidsgiver, rådgiver; -taker — тот, кто берёт или участвует: arbeidstaker, deltaker. -vis — отношение к сказанному: vanligvis, heldigvis, ikke nødvendigvis. Глаголы: si opp, melde seg inn / ut, tjene opp, ta opp, gå galt.' },
  '12': { title: 'Takk for praten, i siste liten: samtaler og faste uttrykk', titleEn: 'Takk for praten, i siste liten: conversations and set expressions', topic: 'OTHER', subtopic: 'Samtale og faste uttrykk', summary: 'Начать разговор: har du hørt at …?, hvordan gikk det med …?, har du et øyeblikk?; поддержать: hva med deg?, apropos …; закончить: takk for praten — ответ i like måte. Устойчивые выражения учат целиком, меняется обычно только глагол: vi har kommet i mål. I siste liten — «в последний момент», i det siste — «в последнее время», глагол в перфекте.' },
  '12b': { title: 'Livet er kort, vondt i ryggen, Mohammed sin jakke, meg selv', titleEn: 'Livet er kort, vondt i ryggen, Mohammed sin jakke, meg selv', topic: 'PRONOUNS', subtopic: 'Meg selv og eieren', summary: 'О жизни и природе вообще — определённая форма: livet er kort. Тело и одежда — без min: vondt i ryggen. Чьё: hvem sin jakke, Mohammed sin jakke — sin / sitt / sine зависит от вещи, после него неопределённая форма. Seg selv — о себе, hverandre — друг друга, selv — «сам, без помощи», av seg selv — «само собой».' },
  '12c': { title: 'Ord og verb: fellesskap, kunnskap, og verb med opp, av, på og fram', titleEn: 'Words and verbs: fellesskap, kunnskap, and verbs with opp, av, på and fram', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: '-skap о людях вместе — et: et fellesskap, et vennskap, et ekteskap; en kunnskap, en egenskap — en. Глаголы: stille opp — прийти и помочь, slappe av, melde seg på / av — записаться / отписаться, ta på seg — надеть или взять на себя, ta fram — достать.' },
  '13': { title: 'Enkelt forklart, litt som, det verste var: å forklare og fortelle', titleEn: 'Enkelt forklart, litt som, det verste var: explaining and telling', topic: 'OTHER', subtopic: 'Forklare og fortelle', summary: 'Объяснить просто: enkelt forklart — дальше сразу глагол, det vil si at — обычный порядок слов, det kalles …; сравнить: litt som, tenk på det som. I motsetning til — «в отличие от», i stedet for — «вместо». Проверить: henger du med? Рассказать: det jeg husker best, er …, det verste var at …, skuffet over, angrer på at. Ha tenkt å — план, tenke på — мысли о ком-то или о чём-то.' },
  '13b': { title: 'Alt tjenesten trenger, maskinen du jobber på, det var jeg som …', titleEn: 'Alt tjenesten trenger, maskinen du jobber på, det var jeg som …', topic: 'PRONOUNS', subtopic: 'Leddsetninger med og uten som', summary: 'Som можно опустить, если в придаточном есть своё подлежащее: alt tjenesten trenger; если som само подлежащее — нельзя. Предлог остаётся в конце: maskinen du jobber på. О месте — der (можно и hvor). Выделить, кто именно: det var jeg som skrev den — всегда det. После se, høre и la — инфинитив без å: vi hørte viftene stoppe; но få noen til å.' },
  '13c': { title: 'Ord og verb: gjenskape, overvåke, og verb med opp, sammen og på', titleEn: 'Words and verbs: gjenskape, overvåke, and verbs with opp, sammen and på', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: 'Gjen- — «снова»: gjenbruke, gjenskape, gjenkjenne; пишется слитно, а igjen — отдельно, после глагола. Over- — «смотреть на всё целиком»: overvåke, en oversikt, или «слишком»: overdrive. Глаголы: starte opp, sette opp, skalere opp / ned, bryte sammen — brøt — har brutt, без дополнения; passe på. Существительные: en oppstart, et oppsett, et sammenbrudd.' },
  '14': { title: 'På den ene siden, jeg tviler på at, det kan hende: mening, tvil og to sider', titleEn: 'På den ene siden, jeg tviler på at, det kan hende: opinion, doubt and two sides', topic: 'OTHER', subtopic: 'Mening, tvil og to sider', summary: 'Сказать, что думаете: slik jeg ser det — дальше сразу глагол; jeg synes — ваше впечатление, jeg tror — вы не знаете точно; jeg kan ta feil, men …. Насколько вы уверены: jeg er sikker på at, trolig, det kan hende at, jeg tviler på at, neppe; skeptisk til. Взвесить: fordelen med … er at, ulempen er at, på den ene siden … på den andre siden, i verste fall, alt i alt.' },
  '14b': { title: 'Jeg fikk testet koden, begge deler, min egen, en slik modell, jeg tror du …', titleEn: 'Jeg fikk testet koden, begge deler, min egen, en slik modell, jeg tror du …', topic: 'OTHER', subtopic: 'Fikk testet, begge, egen, slik og at', summary: 'Få + причастие — «удалось, успел»: jeg fikk testet koden. Begge — двое одного рода, слово в определённой форме: begge modellene; begge deler — «и то и другое». После egen слово без окончания: sitt eget team. Den samme feilen — та же самая, en slik modell — такая. At можно опустить: jeg tror du har rett — порядок слов тот же; после предлога at остаётся: tviler på at.' },
  '14c': { title: 'Ord og verb: målbar, selvsikker, og verb med inn, av, over, på og om', titleEn: 'Words and verbs: målbar, selvsikker, and verbs with inn, av, over, på and om', topic: 'OTHER', subtopic: 'Ordlaging og partikkelverb', summary: '-bar — «это можно сделать»: målbar, lesbar, brukbar. Selv- — «о себе» или «без помощи»: selvsikker, selvstendig, selvbetjent. Глаголы: lime inn — вставить, skru av — отключить, ta over — взять на себя чужое дело, finne på — придумать или выдумать, skrive om — переписать, lære opp — обучить.' },
};

// ─── Course layout: Level (Leksjon) → Module (sub-lesson) → Section → items ──
// A module can hold up to four sections: Nye ord (vocab) → Tekst (lesson) →
// Øvelser (exercises) for a text sub-lesson, or Grammatikk → Øvelser for the
// grammar module. Nye ord / Øvelser only appear when their data is authored.
type Item =
  | { kind: 'lesson'; key: string }
  | { kind: 'vocab'; key: string }
  | { kind: 'grammar'; key: string }
  | { kind: 'exercises'; key: string };

interface ModuleSection {
  key: string;
  title: string;
  items: Item[];
}

interface ModuleDef {
  key: string; // e.g. '1A' — globally unique module-container id namespace
  leksjon: number;
  title: string;
  titleEn: string;
  description: string;
  sections: ModuleSection[];
}

interface LevelDef {
  key: string; // 'lek1' — course-level section id namespace
  title: string;
  subLessons: ModuleDef[];
}

const SEC_VOCAB = 'Nye ord';
const SEC_TEXTS = 'Tekst';
const SEC_GRAMMAR = 'Grammatikk';
const SEC_PRACTICE = 'Øvelser';

const vocabSec = (key: string): ModuleSection => ({
  key: 'nyeord',
  title: SEC_VOCAB,
  items: [{ kind: 'vocab', key }],
});
const textSec = (key: string): ModuleSection => ({
  key: 'tekst',
  title: SEC_TEXTS,
  items: [{ kind: 'lesson', key }],
});
const practiceSec = (key: string): ModuleSection => ({
  key: 'ovelser',
  title: SEC_PRACTICE,
  items: [{ kind: 'exercises', key }],
});

// A text sub-lesson module: Nye ord (if authored) → Tekst → Øvelser (if authored).
const textModule = (key: string): ModuleDef => {
  const meta = lessonMeta[key];
  const sections: ModuleSection[] = [];
  if (vocab[key]) sections.push(vocabSec(key));
  sections.push(textSec(key));
  if (exercises[key]) sections.push(practiceSec(key));
  return {
    key,
    leksjon: Number.parseInt(key, 10),
    title: meta.title,
    titleEn: meta.titleEn,
    description: meta.description,
    sections,
  };
};

// The closing "Grammatikk og øvelser" module: Grammatikk → Øvelser (if authored).
// Grammar exercises are keyed as their rule and wired into its practice pool
// (grammarMeta[key] exists → pool wiring in populateModuleVersion). The
// module holds more than the unit's own topic: `4b` — the B1 atoms the course map gives the
// unit, `4c` — word formation and particle verbs, `4r` — the mixed repetition and the essay,
// which belong to no single rule.
const grammarModule = (num: string): ModuleDef => {
  const meta = grammarMeta[num];
  const keys = [num, `${num}b`, `${num}c`, `${num}r`];
  const rules = keys.filter((key) => grammarMeta[key] !== undefined);
  const practice = keys.filter((key) => exercises[key] !== undefined);
  const sections: ModuleSection[] = [
    { key: 'grammatikk', title: SEC_GRAMMAR, items: rules.map((key) => ({ kind: 'grammar', key })) },
  ];
  if (practice.length > 0) {
    sections.push({
      key: 'ovelser',
      title: SEC_PRACTICE,
      items: practice.map((key) => ({ kind: 'exercises', key })),
    });
  }
  const topics = rules.map((key) => grammarMeta[key].title).join('. ');
  return {
    key: `${num}-gram`,
    leksjon: Number(num),
    title: `${num} — Grammatikk og øvelser`,
    titleEn: `${num} — Grammar and practice`,
    description: practice.length > 0 ? `${topics}${rules.length > 1 ? '. Med' : ', med'} øvelser.` : `${topics}. Øvelser kommer.`,
    sections,
  };
};

// Each leksjon: text modules A/B/C + "D — Les og lytt" + a grammar module.
const leksjon = (num: number, title: string): LevelDef => {
  const n = String(num);
  return {
    key: `lek${n}`,
    title,
    subLessons: [
      textModule(`${n}A`),
      textModule(`${n}B`),
      textModule(`${n}C`),
      textModule(`${n}D`),
      grammarModule(n),
    ],
  };
};

const levels: LevelDef[] = [
  leksjon(1, 'Leksjon 1 — Å søke jobb i IT-bransjen'),
  leksjon(2, 'Leksjon 2 — Første uker på jobb'),
  leksjon(3, 'Leksjon 3 — Prosjektledelse og metodikk'),
  leksjon(4, 'Leksjon 4 — Prosjektets stadier'),
  leksjon(5, 'Leksjon 5 — Utvikling og kodearbeid'),
  leksjon(6, 'Leksjon 6 — Møter på norsk'),
  leksjon(7, 'Leksjon 7 — Feilsøking og brukerstøtte'),
  leksjon(8, 'Leksjon 8 — Design og brukeropplevelse'),
  leksjon(9, 'Leksjon 9 — Kommunikasjon på jobb'),
  leksjon(10, 'Leksjon 10 — Rapporter og presentasjoner'),
  leksjon(11, 'Leksjon 11 — Norsk arbeidsliv og rettigheter'),
  leksjon(12, 'Leksjon 12 — Sosialt på jobb og norske tradisjoner'),
  leksjon(13, 'Leksjon 13 — Sky og DevOps'),
  leksjon(14, 'Leksjon 14 — KI på jobb'),
];

// Flat list of every sub-lesson module, in course order.
const modules: ModuleDef[] = levels.flatMap((l) => l.subLessons);

// ─── Seeding logic ──────────────────────────────────────────────────────────
async function main(): Promise<void> {
  console.log(`Seeding «Norsk på jobb — IT», ${EDITION_NAME} edition (${levels.length} leksjon)…`);

  // Exercise templates must exist (seeded by prisma/seed.ts). Only needed for
  // leksjoner that have authored exercises; resolve upfront so failures are loud.
  // Taken from the data itself, so authoring an exercise on a new template
  // needs no edit here — a hardcoded list would report it as missing even
  // after prisma/seed.ts had seeded it.
  const usedCodes = new Set(Object.values(exercises).flat().map((e) => e.template));
  const templates = await prisma.exerciseTemplate.findMany({
    where: { code: { in: [...usedCodes] } },
  });
  const templateByCode = new Map(templates.map((t) => [t.code, t.id]));
  const missing = [...usedCodes].filter((c) => !templateByCode.has(c));
  if (missing.length > 0) {
    throw new Error(
      `Missing exercise templates: ${missing.join(', ')}. Run "npm run prisma:seed" first.`,
    );
  }

  const courseId = id('container', 'norsk-it');
  const coursePubVersionId = id('version', 'norsk-it-v1');
  const courseDraftVersionId = id('version', 'norsk-it-draft');
  const courseTitle = 'Norsk på jobb — IT';
  const courseDescription =
    'Norsk for IT-folk på B1-nivå: jobbsøknad og intervju, smidig utvikling, møter, ' +
    'code review, drift og support, rapporter og arbeidskultur. Hver leksjon har tekster, ' +
    'ordforråd, grammatikk, muntlige oppgaver med opptak og en kort tekst som læreren vurderer.';

  await prisma.container.upsert({
    where: { id: courseId },
    update: {
      title: courseTitle,
      description: courseDescription,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
      accessTier: ACCESS_TIER,
      levelSystem: 'CEFR',
      currentPublishedVersionId: coursePubVersionId,
    },
    create: {
      id: courseId,
      slug: SLUG,
      containerType: 'COURSE',
      targetLanguage: TARGET_LANG,
      baseLanguage: EXPLANATION_LANG,
      difficultyLevel: LEVEL,
      title: courseTitle,
      description: courseDescription,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
      accessTier: ACCESS_TIER,
      levelSystem: 'CEFR',
    },
  });

  await ensureVersions(courseId, coursePubVersionId, courseDraftVersionId, `Leksjon 1–${levels.length}.`);
  console.log('  ✓ Course container + published/draft versions');

  for (const mod of modules) {
    await seedModule(mod, templateByCode);
    console.log(`  ✓ ${mod.title}`);
  }

  // Atoms after every module: a text sub-lesson's free task may name an atom of the grammar
  // rule its leksjon seeds only in the closing module.
  const atomIdByRef = await seedGrammarAtoms();
  let targetTotal = 0;
  const speechKeys = await platformSpeechTaskKeys();
  for (const mod of modules) {
    for (const item of mod.sections.flatMap((section) => section.items)) {
      if (item.kind !== 'exercises') continue;
      for (const ex of exercises[item.key] ?? []) {
        targetTotal += await seedExerciseTargets(ex, atomIdByRef, speechKeys);
      }
    }
  }
  console.log(`  ✓ Grammar atoms: ${atomIdByRef.size}; exercise targets: ${targetTotal}`);

  // Glossary marks depend on both the lesson variant and the vocabulary items,
  // so derive them once every module has been seeded.
  let markedLessons = 0;
  let markTotal = 0;
  for (const key of Object.keys(vocab)) {
    if (!lessonMeta[key]) continue;
    const marks = await seedGlossaryMarks(key);
    if (marks > 0) {
      markedLessons++;
      markTotal += marks;
    }
  }
  console.log(`  ✓ Glossary marks: ${markTotal} across ${markedLessons} lesson texts`);

  // Text annotations sit on the lesson variant and point at grammar rules, so
  // they too need every module seeded first.
  let spanTotal = 0;
  for (const key of Object.keys(spans)) {
    if (!lessonMeta[key]) continue;
    spanTotal += await seedTextSpans(key);
  }
  console.log(`  ✓ Text spans: ${spanTotal} across ${Object.keys(spans).length} lesson texts`);

  // Rebuild BOTH course versions: one level section per Leksjon, holding its
  // sub-lesson module CONTAINER items. Wiped and recreated each run.
  for (const versionId of [coursePubVersionId, courseDraftVersionId]) {
    await prisma.containerItem.deleteMany({ where: { containerVersionId: versionId } });
    await prisma.containerSection.deleteMany({ where: { containerVersionId: versionId } });
    let modulePosition = 0;
    for (const [levelIndex, level] of levels.entries()) {
      const levelSectionId = id('course-level', `${versionId}:${level.key}`);
      await prisma.containerSection.create({
        data: {
          id: levelSectionId,
          containerVersionId: versionId,
          title: level.title,
          position: levelIndex,
        },
      });
      for (const sub of level.subLessons) {
        await upsertItem(versionId, levelSectionId, modulePosition++, 'CONTAINER', id('module-container', sub.key));
      }
    }
  }

  // The atom graph, then the can-do links: both come last, because both read what the
  // modules ended up holding rather than what the layout says they should hold.
  const vocabKeysOf = (mod: ModuleDef): string[] =>
    mod.sections
      .flatMap((section) => section.items)
      .filter((item) => item.kind === 'vocab')
      .map((item) => item.key);

  const wordsFor = (keys: string[], only: (w: VocabWord) => boolean = () => true): CandidateWord[] =>
    keys.flatMap((key) =>
      (vocab[key]?.words ?? []).flatMap((w, i) =>
        only(w)
          ? [
              {
                vocabularyItemId: id('vocab-item', `${key}-${i}`),
                surfaces: surfacesOf(w.word, w.grammaticalProperties ?? null),
                isVerb: w.partOfSpeech === 'VERB',
              },
            ]
          : [],
      ),
    );

  // Which words an exercise may be credited with practising: the ones its own module
  // teaches, or — for the grammar module, which teaches no words of its own — the ones
  // of its Leksjon. Widening it to the whole course would credit an exercise for every
  // common noun that happens to appear in it. Expressions are the exception: a unit practises
  // them across its sub-lessons, and a phrase of several words is not in a text by accident.
  const candidates: ExerciseCandidates[] = [];
  for (const level of levels) {
    const levelKeys = level.subLessons.flatMap(vocabKeysOf);
    const levelWords = wordsFor(levelKeys);
    const levelPhrases = wordsFor(levelKeys, (w) => w.partOfSpeech === 'PHRASE' && /\s/.test(w.word));
    for (const mod of level.subLessons) {
      const own = vocabKeysOf(mod);
      const words = own.length > 0 ? [...wordsFor(own), ...levelPhrases] : levelWords;
      for (const item of mod.sections.flatMap((section) => section.items)) {
        if (item.kind !== 'exercises') continue;
        for (const ex of exercises[item.key] ?? []) {
          candidates.push({
            exerciseId: id('exercise', ex.key),
            words,
            named: (ex.wordTargets ?? []).map((target) => vocabItemIdOf(ex.key, target.word)),
          });
        }
      }
    }
  }

  const atoms = await linkPracticedAtoms(prisma, {
    candidates,
    createdByUserId: TEACHER_ID,
    ownerSchoolId: SCHOOL_ID,
  });
  console.log(
    `  \u2713 Practised atoms: ${atoms.vocabulary} vocabulary, ${atoms.grammar} grammar ` +
      `(${atoms.unlinked} of ${candidates.length} exercises matched nothing)`,
  );

  await linkExercisesToTexts(
    prisma,
    modules.map((mod) => id('module-container', mod.key)),
    TEACHER_ID,
  );

  const links: ModuleLink[] = modules.map((mod) => ({
    containerId: id('module-container', mod.key),
    title: mod.title,
    vocabularyItemIds: wordsFor(vocabKeysOf(mod)).map((w) => w.vocabularyItemId),
  }));

  const linked = await linkModulesToCanDo(prisma, {
    level: LEVEL,
    modules: links,
    createdByUserId: TEACHER_ID,
    ownerSchoolId: SCHOOL_ID,
  });
  console.log(
    `  \u2713 Can-do links: ${linked.targets} TARGETS, ${linked.introduces} INTRODUCES` +
      (linked.modulesWithoutTargets.length > 0
        ? ` (no exercises, so no descriptor: ${linked.modulesWithoutTargets.join(', ')})`
        : ''),
  );

  console.log('Done.');
}

// Every container keeps exactly one PUBLISHED (v1) and one DRAFT (v2) version.
async function ensureVersions(
  containerId: string,
  pubVersionId: string,
  draftVersionId: string,
  changelog: string,
): Promise<void> {
  await prisma.containerVersion.upsert({
    where: { id: pubVersionId },
    update: { status: 'PUBLISHED' },
    create: {
      id: pubVersionId,
      containerId,
      versionNumber: 1,
      status: 'PUBLISHED',
      changelog,
      createdByUserId: TEACHER_ID,
      publishedAt: new Date(),
      publishedByUserId: TEACHER_ID,
    },
  });
  await prisma.containerVersion.upsert({
    where: { id: draftVersionId },
    update: { status: 'DRAFT' },
    create: {
      id: draftVersionId,
      containerId,
      versionNumber: 2,
      status: 'DRAFT',
      changelog: 'Redigerbart utkast.',
      createdByUserId: TEACHER_ID,
    },
  });
  await prisma.container.update({
    where: { id: containerId },
    data: { currentPublishedVersionId: pubVersionId },
  });
}

async function seedModule(mod: ModuleDef, templateByCode: Map<string, string>): Promise<void> {
  const moduleContainerId = id('module-container', mod.key);
  const modulePubVersionId = id('module-version', mod.key);
  const moduleDraftVersionId = id('module-version-draft', mod.key);

  await prisma.container.upsert({
    where: { id: moduleContainerId },
    update: {
      title: mod.title,
      description: mod.description,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
      accessTier: EDITION.moduleTier(mod.leksjon),
      currentPublishedVersionId: modulePubVersionId,
    },
    create: {
      id: moduleContainerId,
      containerType: 'MODULE',
      targetLanguage: TARGET_LANG,
      baseLanguage: EXPLANATION_LANG,
      difficultyLevel: LEVEL,
      title: mod.title,
      description: mod.description,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
      accessTier: EDITION.moduleTier(mod.leksjon),
    },
  });

  await ensureVersions(moduleContainerId, modulePubVersionId, moduleDraftVersionId, 'Initial modulinnhold.');

  await prisma.containerLocalization.upsert({
    where: { containerId_languageCode: { containerId: moduleContainerId, languageCode: 'en' } },
    update: { title: mod.titleEn, description: mod.description },
    create: {
      containerId: moduleContainerId,
      languageCode: 'en',
      title: mod.titleEn,
      description: mod.description,
      createdByUserId: TEACHER_ID,
    },
  });

  for (const versionId of [modulePubVersionId, moduleDraftVersionId]) {
    await populateModuleVersion(versionId, mod, templateByCode);
  }
}

async function populateModuleVersion(
  versionId: string,
  mod: ModuleDef,
  templateByCode: Map<string, string>,
): Promise<void> {
  await prisma.containerItem.deleteMany({ where: { containerVersionId: versionId } });
  await prisma.containerSection.deleteMany({ where: { containerVersionId: versionId } });

  let itemPosition = 0;
  for (const [sectionIndex, section] of mod.sections.entries()) {
    const sectionId = id('module-section', `${versionId}:${section.key}`);
    await prisma.containerSection.create({
      data: {
        id: sectionId,
        containerVersionId: versionId,
        title: section.title,
        position: sectionIndex,
      },
    });

    for (const item of section.items) {
      if (item.kind === 'lesson') {
        await seedLesson(item.key);
        await upsertItem(versionId, sectionId, itemPosition++, 'LESSON', id('lesson', item.key));
      } else if (item.kind === 'vocab') {
        await seedVocab(item.key);
        await upsertItem(versionId, sectionId, itemPosition++, 'VOCABULARY_LIST', id('vocab', item.key));
      } else if (item.kind === 'grammar') {
        await seedGrammar(item.key);
        await upsertItem(versionId, sectionId, itemPosition++, 'GRAMMAR_RULE', id('grammar', item.key));
      } else {
        // exercises: seed each, and wire into the grammar rule's practice pool
        // only when the Leksjon has a grammar rule with this key (grammar module).
        const hasGrammarRule = grammarMeta[item.key] !== undefined;
        const grammarId = id('grammar', item.key);
        for (const [exIndex, ex] of exercises[item.key].entries()) {
          await seedExercise(ex, templateByCode.get(ex.template)!);
          if (hasGrammarRule) {
            const poolId = id('grammar-pool', ex.key);
            await prisma.grammarRuleExercisePool.upsert({
              where: { id: poolId },
              update: { position: exIndex },
              create: {
                id: poolId,
                grammarRuleId: grammarId,
                exerciseId: id('exercise', ex.key),
                position: exIndex,
                addedByUserId: TEACHER_ID,
              },
            });
          }
          await upsertItem(versionId, sectionId, itemPosition++, 'EXERCISE', id('exercise', ex.key));
        }
        // An exercise that left the rule (moved to another part of the module, or dropped) leaves its
        // practice pool too. The seed's rows have uuidv5 ids; a row added in the editor has a random
        // one and is not the seed's to remove.
        if (hasGrammarRule) {
          const current = new Set(exercises[item.key].map((ex) => id('grammar-pool', ex.key)));
          const pool = await prisma.grammarRuleExercisePool.findMany({
            where: { grammarRuleId: grammarId },
            select: { id: true },
          });
          const stale = pool.filter((row) => row.id[14] === '5' && !current.has(row.id));
          await prisma.grammarRuleExercisePool.deleteMany({
            where: { id: { in: stale.map((row) => row.id) } },
          });
        }
      }
    }
  }
}

async function seedLesson(key: string): Promise<void> {
  const meta = lessonMeta[key];
  const lessonId = id('lesson', key);
  await prisma.lesson.upsert({
    where: { id: lessonId },
    update: { title: meta.title, description: meta.description, ownerUserId: TEACHER_ID, ownerSchoolId: SCHOOL_ID, visibility: VISIBILITY },
    create: {
      id: lessonId,
      targetLanguage: TARGET_LANG,
      difficultyLevel: LEVEL,
      slug: `${SLUG}-${key.toLowerCase()}`,
      title: meta.title,
      description: meta.description,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
    },
  });
  const variantId = id('lesson-variant', key);
  const existing = await prisma.lessonContentVariant.findUnique({
    where: { id: variantId },
    select: { bodyMarkdown: true },
  });
  const body = keepNarration(readBody('lessons', key, meta.title), existing?.bodyMarkdown ?? null);
  await prisma.lessonContentVariant.upsert({
    where: { id: variantId },
    update: { bodyMarkdown: body, displayTitle: meta.title, displayDescription: meta.description, status: 'PUBLISHED' },
    create: {
      id: variantId,
      lessonId,
      explanationLanguage: EXPLANATION_LANG,
      minLevel: LEVEL,
      maxLevel: LEVEL,
      displayTitle: meta.title,
      displayDescription: meta.description,
      bodyMarkdown: body,
      estimatedReadingMinutes: 6,
      status: 'PUBLISHED',
      createdByUserId: TEACHER_ID,
      lastEditedByUserId: TEACHER_ID,
      publishedAt: new Date(),
    },
  });
}

async function seedGrammar(key: string): Promise<void> {
  const meta = grammarMeta[key];
  const grammarId = id('grammar', key);
  await prisma.grammarRule.upsert({
    where: { id: grammarId },
    update: { title: meta.title, subtopic: meta.subtopic, ownerUserId: TEACHER_ID, ownerSchoolId: SCHOOL_ID, visibility: VISIBILITY },
    create: {
      id: grammarId,
      slug: `${SLUG}-leksjon-${key}-grammatikk`,
      targetLanguage: TARGET_LANG,
      difficultyLevel: LEVEL,
      topic: meta.topic as never,
      subtopic: meta.subtopic,
      title: meta.title,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
    },
  });
  const explanationId = id('grammar-explanation', key);
  const body = readBody('grammar', key, meta.title);
  await prisma.grammarRuleExplanation.upsert({
    where: { id: explanationId },
    update: { bodyMarkdown: body, displayTitle: meta.title, displaySummary: meta.summary, status: 'PUBLISHED' },
    create: {
      id: explanationId,
      grammarRuleId: grammarId,
      explanationLanguage: EXPLANATION_LANG,
      minLevel: LEVEL,
      maxLevel: LEVEL,
      displayTitle: meta.title,
      displaySummary: meta.summary,
      bodyMarkdown: body,
      estimatedReadingMinutes: 6,
      status: 'PUBLISHED',
      createdByUserId: TEACHER_ID,
      lastEditedByUserId: TEACHER_ID,
      publishedAt: new Date(),
    },
  });
}

/**
 * The atoms of every seeded grammar rule, upserted by (rule, key): the key is the address
 * review cards and targets hang on, so a row keeps its id for as long as its key lives, even
 * one an author made in the editor. A rule's live atoms the data no longer lists are
 * soft-deleted (they may own cards elsewhere); a listed one that was retired comes back.
 * Returns the atom id per `<rule>:<key>`.
 */
async function seedGrammarAtoms(): Promise<Map<string, string>> {
  const seededRules = new Set(
    modules.flatMap((mod) => mod.sections.flatMap((s) => s.items)).filter((i) => i.kind === 'grammar').map((i) => i.key),
  );
  const unknown = Object.keys(grammarAtoms).filter((rule) => !seededRules.has(rule));
  if (unknown.length > 0) {
    throw new Error(`grammar-atoms.json names rules this seed does not seed: ${unknown.join(', ')}`);
  }

  const byRef = new Map<string, string>();
  for (const rule of seededRules) {
    const grammarRuleId = id('grammar', rule);
    const atoms = grammarAtoms[rule] ?? [];
    // Positions are unique among a rule's live atoms, so the old ones are moved out of the
    // way first: an atom inserted in the middle of the list would otherwise collide.
    await prisma.grammarRuleAtom.updateMany({
      where: { grammarRuleId, deletedAt: null },
      data: { position: { increment: 10_000 } },
    });
    for (const [position, atom] of atoms.entries()) {
      const data = { title: atom.title, description: atom.description, track: atom.track, position };
      const live = await prisma.grammarRuleAtom.findFirst({
        where: { grammarRuleId, key: atom.key, deletedAt: null },
        select: { id: true },
      });
      const atomId = live?.id ?? id('grammar-atom', `${rule}:${atom.key}`);
      await prisma.grammarRuleAtom.upsert({
        where: { id: atomId },
        update: { ...data, deletedAt: null },
        create: { id: atomId, grammarRuleId, key: atom.key, createdByUserId: TEACHER_ID, ...data },
      });
      byRef.set(`${rule}:${atom.key}`, atomId);
      if (atom.catalog !== undefined) await linkToCatalog(atomId, `${rule}:${atom.key}`, atom.catalog);
    }
    await prisma.grammarRuleAtom.updateMany({
      where: { grammarRuleId, deletedAt: null, key: { notIn: atoms.map((a) => a.key) } },
      data: { deletedAt: new Date() },
    });
  }
  return byRef;
}

/** Links a course atom to its catalogue atom; does nothing when it already is. */
async function linkToCatalog(courseAtomId: string, ref: string, catalogAtomId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const linked = await writeCatalogLink(tx, { courseAtomId, catalogAtomId });
    if (linked.isFail) {
      throw new Error(
        `${ref} → ${catalogAtomId}: ${linked.error}. Is the catalogue seeded (prisma/seed-grammar-catalog.ts)?`,
      );
    }
  });
}

/** The keys a course may name; seed-speech-tasks.ts writes them. */
async function platformSpeechTaskKeys(): Promise<Set<string>> {
  const rows = await prisma.canDoDescriptor.findMany({
    where: { ownerSchoolId: null, key: { not: null }, deletedAt: null },
    select: { key: true },
  });
  return new Set(rows.map((row) => row.key as string));
}

/**
 * The exercise's targets as the data names them; any other target of the exercise is
 * removed, so a target dropped from the data leaves the exercise too. Same shape as
 * seed-norsk-uttale.ts (`exercise_item_targets`, ids from the seed's namespace).
 */
async function seedExerciseTargets(
  ex: ExerciseDef,
  atomIdByRef: Map<string, string>,
  speechKeys: ReadonlySet<string>,
): Promise<number> {
  const exerciseId = id('exercise', ex.key);
  const row = (
    ref: string,
    target: { role: 'focus' | 'context'; item?: string },
    atomType: 'GRAMMAR_RULE_ATOM' | 'VOCABULARY_ITEM' | 'SPEECH_TASK',
    atomId: string,
    criteria: SpeechCriteria | null = null,
  ) => ({
    targetId: id('exercise-target', `${ex.key}:${target.item ?? ''}:${ref}`),
    itemKey: target.item ?? null,
    atomType,
    atomId,
    role: target.role === 'focus' ? ('FOCUS' as const) : ('CONTEXT' as const),
    criteria: criteria === null ? Prisma.DbNull : { ...criteria },
  });
  const rows = (ex.targets ?? []).map((target) => {
    const atomId = atomIdByRef.get(target.atom);
    if (atomId === undefined) {
      throw new Error(`${ex.key}: target names atom ${target.atom}, which grammar-atoms.json does not list`);
    }
    return row(target.atom, target, 'GRAMMAR_RULE_ATOM', atomId);
  });
  for (const target of ex.wordTargets ?? []) {
    rows.push(row(target.word, target, 'VOCABULARY_ITEM', vocabItemIdOf(ex.key, target.word)));
  }
  const speech = planSpeechTargets(ex, speechKeys);
  for (const task of speech) {
    const target = { role: 'focus' as const, item: task.item };
    rows.push(row(task.task, target, 'SPEECH_TASK', task.task, task.criteria));
  }
  // Removed first: the editor and scripts write rows under ids of their own, and one left
  // in place would collide with the seed's row for the same item and atom.
  await prisma.exerciseItemTarget.deleteMany({
    where: { exerciseId, id: { notIn: rows.map((row) => row.targetId) } },
  });
  for (const { targetId, itemKey, atomType, atomId, role, criteria } of rows) {
    await prisma.exerciseItemTarget.upsert({
      where: { id: targetId },
      update: { itemKey, atomType, atomId, role, criteria },
      create: {
        id: targetId,
        exerciseId,
        itemKey,
        atomType,
        atomId,
        role,
        criteria,
        createdByUserId: TEACHER_ID,
      },
    });
  }
  return rows.length;
}

/** The item a `<vocab key>:<entry>` reference names. */
function vocabItemIdOf(exerciseKey: string, ref: string): string {
  const colon = ref.indexOf(':');
  const key = ref.slice(0, colon);
  const index = (vocab[key]?.words ?? []).findIndex((w) => w.word === ref.slice(colon + 1));
  if (index < 0) throw new Error(`${exerciseKey}: names the word ${ref}, which vocab.json does not list`);
  return id('vocab-item', `${key}-${index}`);
}

async function seedVocab(key: string): Promise<void> {
  const section = vocab[key];
  const listId = id('vocab', key);
  await prisma.vocabularyList.upsert({
    where: { id: listId },
    // autoAddToSrs is in the update branch too: it is the difference between meeting a
    // unit's words and committing to drill them, and a re-seed must not quietly hand
    // every word of the course back to the scheduler.
    update: {
      title: section.title,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
      autoAddToSrs: false,
    },
    create: {
      id: listId,
      slug: `${SLUG}-${key.toLowerCase()}-ordforraad`,
      title: section.title,
      description: `Ordforråd til ${section.title}.`,
      targetLanguage: TARGET_LANG,
      difficultyLevel: LEVEL,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
      // This is a self-study course: enrolling is the learner saying they want to read
      // it, not that they want every word of it in tomorrow's review queue. The words
      // enter the scheduler when the learner adds them from the vocabulary page.
      // Teacher-assigned lists are the case for leaving this on.
      autoAddToSrs: false,
    },
  });
  for (const [i, w] of section.words.entries()) {
    const itemId = id('vocab-item', `${key}-${i}`);
    await prisma.vocabularyItem.upsert({
      where: { id: itemId },
      update: {
        word: w.word,
        position: i,
        partOfSpeech: w.partOfSpeech as never,
        grammaticalProperties: (w.grammaticalProperties ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      },
      create: {
        id: itemId,
        vocabularyListId: listId,
        word: w.word,
        position: i,
        partOfSpeech: w.partOfSpeech as never,
        grammaticalProperties: (w.grammaticalProperties ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      },
    });
    const translationId = id('vocab-translation', `${key}-${i}`);
    await prisma.vocabularyItemTranslation.upsert({
      where: { id: translationId },
      update: { primaryTranslation: w.translation, lastEditedByUserId: TEACHER_ID },
      create: {
        id: translationId,
        vocabularyItemId: itemId,
        translationLanguage: EXPLANATION_LANG,
        primaryTranslation: w.translation,
        createdByUserId: TEACHER_ID,
        lastEditedByUserId: TEACHER_ID,
      },
    });
  }
}

/**
 * Counts whole-word occurrences of `surface` in `body`.
 *
 * Boundaries are letter/mark/number lookarounds rather than `\b`, matching the
 * reader's glossary tokenizer (web: features/learning/lib/tokenize-glossary.ts).
 * `\b` has ASCII semantics, so it treats æøå as non-letters and would report a
 * false hit for «er» inside «hjerte».
 */
function countOccurrences(body: string, surface: string): number {
  const escaped = surface.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
  return [...body.matchAll(re)].length;
}

/** Surface forms a word can appear as: the lemma plus every inflection the data carries. */
function surfaceForms(w: VocabWord): string[] {
  const values = [w.word, ...Object.values(w.grammaticalProperties ?? {})]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim())
    // `gender: "masculine"` and `verb_class` are metadata, not surface forms; they
    // are filtered by never occurring in a Norwegian body text, but drop the known
    // ones explicitly so a stray match can't create a bogus mark.
    .filter((v) => !GRAMMAR_METADATA_VALUES.has(v.toLowerCase()));
  return [...new Map(values.map((v) => [v.toLowerCase(), v])).values()];
}

const GRAMMAR_METADATA_VALUES = new Set(['masculine', 'feminine', 'neuter', 'a-verb', 'e-verb']);

/**
 * Derives glossary marks for a text sub-lesson: every word of the leksjon's
 * vocabulary list that actually occurs in the lesson body, in any of its
 * declared forms. Marks the seed no longer derives are removed, so an edited
 * body text doesn't leave stale highlights behind.
 */
async function seedGlossaryMarks(key: string): Promise<number> {
  const section = vocab[key];
  if (!section) return 0;

  const variantId = id('lesson-variant', key);
  const body = readBody('lessons', key, lessonMeta[key].title);

  const keptIds: string[] = [];
  for (const [i, w] of section.words.entries()) {
    const occurrences = surfaceForms(w).reduce((sum, form) => sum + countOccurrences(body, form), 0);
    if (occurrences === 0) continue;

    const markId = id('glossary-mark', `${key}-${i}`);
    keptIds.push(markId);
    await prisma.lessonVariantGlossaryMark.upsert({
      where: { id: markId },
      update: { occurrenceCount: occurrences },
      create: {
        id: markId,
        lessonContentVariantId: variantId,
        vocabularyItemId: id('vocab-item', `${key}-${i}`),
        occurrenceCount: occurrences,
      },
    });
  }

  await prisma.lessonVariantGlossaryMark.deleteMany({
    where: { lessonContentVariantId: variantId, id: { notIn: keptIds } },
  });

  return keptIds.length;
}

/**
 * Splits a lesson body exactly as the read model does
 * (MarkdownParagraphSplitterService): blank-line delimited, trimmed, empties
 * dropped. Span offsets are into these paragraphs, so the two splitters must
 * not drift apart.
 */
function splitParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/**
 * Locates an authored phrase in a body, tolerating the body's hard line wraps:
 * whitespace in the phrase matches any run of whitespace in the paragraph.
 * Returns the paragraph index and the *actual* slice, which becomes the span's
 * text_snapshot — the reader compares that snapshot against the live body, so
 * it must be the paragraph's own characters, not the authored phrase.
 */
function locatePhrase(
  paragraphs: string[],
  phrase: string,
  occurrence: number,
): { paragraphIndex: number; charStart: number; charEnd: number; snapshot: string } | null {
  const pattern = phrase
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');

  for (const [paragraphIndex, paragraph] of paragraphs.entries()) {
    const matches = [...paragraph.matchAll(new RegExp(pattern, 'gu'))];
    const match = matches[occurrence - 1];
    if (!match || match.index === undefined) continue;
    return {
      paragraphIndex,
      charStart: match.index,
      charEnd: match.index + match[0].length,
      snapshot: match[0],
    };
  }
  return null;
}

/**
 * Seeds the authored grammar/chunk annotations for one text sub-lesson.
 *
 * Offsets are derived from the body here rather than stored in the data file:
 * an authored character offset would silently point at the wrong words after
 * any edit to the text, while a phrase either still occurs or fails loudly.
 *
 * Cleanup is deliberately limited to this seed's own deterministic ids (a
 * window past the current entry count), so removing an entry from spans.json
 * drops its span while annotations an author created in the UI are left alone.
 */
async function seedTextSpans(key: string): Promise<number> {
  const entries = spans[key];
  const variantId = id('lesson-variant', key);
  const paragraphs = splitParagraphs(readBody('lessons', key, lessonMeta[key].title));

  const keptIds: string[] = [];
  for (const [i, def] of entries.entries()) {
    const at = locatePhrase(paragraphs, def.phrase, def.occurrence ?? 1);
    if (!at) {
      throw new Error(
        `Span phrase not found in lesson ${key}: "${def.phrase}". ` +
          'The body text changed — update prisma/data/norsk-it/spans.json.',
      );
    }

    const spanId = id('text-span', `${key}-${i}`);
    keptIds.push(spanId);
    const data = {
      paragraphIndex: at.paragraphIndex,
      charStart: at.charStart,
      charEnd: at.charEnd,
      kind: (def.kind === 'grammar' ? 'GRAMMAR' : 'CHUNK') as never,
      refId: def.kind === 'grammar' ? id('grammar', def.grammarKey!) : null,
      textSnapshot: at.snapshot,
      note: def.note ?? null,
    };
    await prisma.lessonTextSpan.upsert({
      where: { id: spanId },
      update: data,
      create: {
        id: spanId,
        lessonContentVariantId: variantId,
        createdByUserId: TEACHER_ID,
        ...data,
      },
    });
  }

  const staleIds = Array.from({ length: 20 }, (_, n) => id('text-span', `${key}-${entries.length + n}`));
  await prisma.lessonTextSpan.deleteMany({ where: { id: { in: staleIds } } });

  return keptIds.length;
}

// Free-form tasks take longer than a minute; the course home sums these.
const DURATION: Record<string, number> = { read_aloud: 300, writing_task: 900 };

// Listening tasks name their sub-lesson by key; see lesson-audio.ts.
const lessonForAudio = (key: string) =>
  lessonMeta[key] === undefined
    ? undefined
    : { lessonId: id('lesson', key), variantId: id('lesson-variant', key), body: readBody('lessons', key, lessonMeta[key].title) };

async function seedExercise(def: ExerciseDef, templateId: string): Promise<void> {
  const ex = { ...def, content: resolveLessonAudio(def.content, TARGET_LANG, lessonForAudio) };
  const exerciseId = id('exercise', ex.key);
  await prisma.exercise.upsert({
    where: { id: exerciseId },
    // `exerciseTemplateId` is updated, not only created: an exercise may be rewritten
    // onto another template (the first lesson's gap-fills moved from word_bank_fill and
    // fill_in_blank to word_bank_gap_fill), and leaving the old template on the row
    // would pair new content with the schema and runner of the old type.
    update: { exerciseTemplateId: templateId, content: ex.content, expectedAnswers: ex.expectedAnswers, ownerUserId: TEACHER_ID, ownerSchoolId: SCHOOL_ID, visibility: VISIBILITY },
    create: {
      id: exerciseId,
      exerciseTemplateId: templateId,
      targetLanguage: TARGET_LANG,
      sourceLanguage: EXPLANATION_LANG,
      difficultyLevel: LEVEL,
      content: ex.content,
      expectedAnswers: ex.expectedAnswers,
      ownerUserId: TEACHER_ID,
      ownerSchoolId: SCHOOL_ID,
      visibility: VISIBILITY,
      estimatedDurationSeconds: DURATION[ex.template] ?? 60,
    },
  });
  const instructionId = id('exercise-instruction', ex.key);
  await prisma.exerciseInstruction.upsert({
    where: { id: instructionId },
    update: { instructionText: ex.instruction, hintText: ex.hint ?? null },
    create: {
      id: instructionId,
      exerciseId,
      instructionLanguage: EXPLANATION_LANG,
      instructionText: ex.instruction,
      hintText: ex.hint ?? null,
    },
  });
}

async function upsertItem(
  versionId: string,
  sectionId: string | null,
  position: number,
  itemType: string,
  targetId: string,
): Promise<void> {
  const itemId = id('container-item', `${versionId}:${itemType}:${targetId}`);
  await prisma.containerItem.upsert({
    where: { id: itemId },
    update: { position, sectionId },
    create: {
      id: itemId,
      containerVersionId: versionId,
      position,
      itemType: itemType as never,
      itemId: targetId,
      sectionId,
    },
  });
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
