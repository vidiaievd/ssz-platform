// Demo data behind the product screenshots of the public site (plan 108, session D1).
//
// Everything is made through the API, as a person would make it. Every step looks for what it is
// about to make first, so a second run adds nothing.
//
// Step 1: accounts, names, tariffs, one school with its AI settings, one tutor workspace, their
// groups and members, and the learner who studies alone.
// Step 2: the course of the school's groups, the weekly timetable, the teaching plan, the month
// already taught (attendance, journal, marks).
// Step 3: what the learners have done — exercises handed in (with mistakes), essays a teacher
// marked with the rules to repeat, the lone learner's words, the tutor's own course.
// Step 4: English and Norwegian for what the learner's screens show (OQ-231) — the course is
// explained in Russian only, and no screenshot may carry Russian. Only what gets into a frame.
//
// The school's AI is switched off while the essays are handed in, so that no model drafts them.
//
// SQL: one statement only (`shiftBack`) — the API lays a timetable from today onwards, so the
// dates of a freshly laid one are moved back to give the group a month of history.
//
// All people are made up (`demo-…@example.test`). No paid AI call is made here.
//
// Preconditions: the dev stand is up; MailHog holds the verification letters; a platform super
// admin with MFA exists (`ssz-platform-web/docs/plan/live-check/admin_token.sh`).
//
// Usage (from infrastructure/, Node 22.6+):
//   node --experimental-strip-types scripts/plan-108-demo-data.mts
// Env overrides: GATEWAY, MAILHOG, DEV_PASSWORD, ADMIN_EMAIL, ADMIN_TOKEN_SH, POSTGRES_CONTAINER, ENGINE,
// INTERNAL_SERVICE_TOKEN (else read from .env.dev).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GATEWAY = process.env.GATEWAY ?? 'http://localhost';
const MAILHOG = process.env.MAILHOG ?? 'http://localhost:8025';
const PASSWORD = process.env.DEV_PASSWORD ?? '!Password1234';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'live-super@example.test';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_TOKEN_SH =
  process.env.ADMIN_TOKEN_SH ??
  path.resolve(HERE, '../../../ssz-platform-web/docs/plan/live-check/admin_token.sh');

const CONSENT = { termsVersion: '2026-12-01', privacyVersion: '2026-12-01' };
const POSTGRES = process.env.POSTGRES_CONTAINER ?? 'infrastructure-postgres-1';
const REASON = 'plan 108: demo data for the site screenshots';

// --- The cast ---------------------------------------------------------------------------------

type Role = 'student' | 'tutor' | 'school_admin';
interface Person {
  key: string;
  name: string;
  role: Role;
}

const person = (key: string, name: string, role: Role = 'student'): Person => ({ key, name, role });
const email = (p: Person) => `demo-${p.key}@example.test`;

const OWNER = person('owner', 'Ingrid Solheim', 'school_admin');
const TEACHERS = [
  person('teacher-1', 'Marte Haugland', 'tutor'),
  person('teacher-2', 'Jonas Brekke', 'tutor'),
];
/** Group A: the one the schedule, the journal and the progress screens show. */
const GROUP_A = [
  person('student-1', 'Olena Kovalenko'),
  person('student-2', 'Amir Haddad'),
  person('student-3', 'Marta Nowak'),
  person('student-4', 'Diego Ramos'),
  person('student-5', 'Linh Tran'),
  person('student-6', 'Yonas Tesfaye'),
];
const GROUP_B = [
  person('student-7', 'Priya Nair'),
  person('student-8', 'Tomasz Zielinski'),
  person('student-9', 'Sara Lindqvist'),
];
const TUTOR = person('tutor', 'Kari Nordby', 'tutor');
const TUTOR_GROUPS = [
  { name: 'Tirsdag 18:00', students: [person('pupil-1', 'Iryna Melnyk'), person('pupil-2', 'Rashid Aliyev')] },
  { name: 'Torsdag 19:00', students: [person('pupil-3', 'Elena Rossi'), person('pupil-4', 'Kwame Mensah')] },
];
const SOLO_LEARNER = person('learner', 'Andrii Bondar');

const SCHOOL = { name: 'Fjordlyng Språkskole', slug: 'fjordlyng' };

// --- The term ---------------------------------------------------------------------------------

/** The public course both school groups follow. */
const COURSE_ID = 'd1c3f92e-b22d-5fbc-82ce-89ac1f8ffac0';
const TERM = { startDate: '2026-11-30', endDate: '2027-04-30' };
const SLOTS_A = [
  { weekday: 'mon', startTime: '18:00', endTime: '19:30', room: 'Rom 2' },
  { weekday: 'wed', startTime: '18:00', endTime: '19:30', room: 'Rom 2' },
];
const SLOTS_B = [
  { weekday: 'tue', startTime: '10:00', endTime: '11:30', room: 'Rom 1' },
  { weekday: 'thu', startTime: '10:00', endTime: '11:30', room: 'Rom 1' },
];
/** The Christmas break: sessions from this day on that are already past were cancelled. */
const HOLIDAYS_FROM = '2026-12-22';
/** The journal of group A, one entry per lesson evening, oldest first: who came and what happened. */
const JOURNAL = [
  { attendance: 6, note: 'Bli kjent. Vi leste stillingsannonsen og samlet ord om krav og erfaring.' },
  { attendance: 6, note: 'Arbeidsoppgaver og kvalifikasjoner. Hjemme: les teksten en gang til.' },
  { attendance: 5, note: 'CV på norsk. Mange spørsmål om rekkefølgen på utdanning og erfaring.' },
  { attendance: 6, note: 'Søknadsbrev. Parvis: skriv første avsnitt og bytt.' },
  { attendance: 4, note: 'Jobbintervjuet. V2 etter «derfor» glipper fortsatt – tas opp igjen.' },
  { attendance: 5, note: 'Rollespill: intervju. Bra flyt, øve mer på oppfølgingsspørsmål.' },
  { attendance: 6, note: 'Lønnsforhandling og tilbud. Oppsummering før jul.' },
];
/** The same for group B: three people, mornings. */
const JOURNAL_B = [
  { attendance: 3, note: 'Stillingsannonser fra Finn.no. Hva står det egentlig?' },
  { attendance: 3, note: 'Erfaring og utdanning. Vi øvde på preteritum og perfektum.' },
  { attendance: 2, note: 'CV-en. Sara var borte, får oppgavene på e-post.' },
  { attendance: 3, note: 'Søknadsbrevet, andre utkast.' },
  { attendance: 3, note: 'Intervju: å snakke om seg selv i to minutter.' },
  { attendance: 3, note: 'Spørsmål til arbeidsgiveren.' },
  { attendance: 2, note: 'Repetisjon før jul.' },
];
/** Marks of the first checkpoint, in the order of group A; each later one is a little higher. */
const MARKS = [88, 74, 91, 67, 82, 55];

// --- HTTP -------------------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class ApiError extends Error {
  status: number;
  body: string;
  constructor(what: string, status: number, body: string) {
    super(`${what} → ${status} ${body.slice(0, 400)}`);
    this.status = status;
    this.body = body;
  }
}

async function api<T = any>(method: string, url: string, token?: string, body?: unknown): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${GATEWAY}/api/v1/${url}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    // The gateway answers 503 when its rate limit is hit (`/auth` has a tight one).
    if (res.status === 503 && attempt < 8) {
      await sleep(3000);
      continue;
    }
    if (!res.ok) throw new ApiError(`${method} ${url}`, res.status, text);
    return (text ? JSON.parse(text) : null) as T;
  }
}

/** Waits for something another service builds from an event. */
async function eventually<T>(what: string, read: () => Promise<T | undefined>): Promise<T> {
  for (let i = 0; i < 30; i++) {
    const value = await read();
    if (value !== undefined) return value;
    await sleep(1000);
  }
  throw new Error(`timed out waiting for ${what}`);
}

const made: string[] = [];
const did = (what: string) => {
  made.push(what);
  console.log(`  + ${what}`);
};

// --- Accounts ---------------------------------------------------------------------------------

interface Account extends Person {
  id: string;
  token: string;
}

const userIdOf = (token: string): string =>
  JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).sub;

async function login(address: string): Promise<string | null> {
  try {
    const res = await api('POST', 'auth/login', undefined, {
      email: address,
      password: PASSWORD,
      clientType: 'web',
    });
    return res.accessToken ?? null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

async function verificationCode(address: string): Promise<string> {
  return eventually(`the verification letter of ${address}`, async () => {
    const res = await fetch(`${MAILHOG}/api/v2/search?kind=to&query=${encodeURIComponent(address)}`);
    const { items } = (await res.json()) as { items: { Content: { Body: string } }[] };
    for (const item of items) {
      // Quoted-printable: soft line breaks first, then the letters are plain enough for six digits.
      const text = item.Content.Body.replace(/=\r?\n/g, '').replace(/=3D/g, '=');
      const parts = /Content-Transfer-Encoding: base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/.exec(text);
      const readable = parts ? Buffer.from(parts[1]!, 'base64').toString() : text;
      const code = />\s*(\d{6})\s*</.exec(readable) ?? /(?:^|\n)\s*(\d{6})\s*(?:\r?\n|$)/.exec(readable);
      if (code) return code[1];
    }
    return undefined;
  });
}

async function account(p: Person): Promise<Account> {
  const address = email(p);
  let token = await login(address);
  if (!token) {
    await api('POST', 'auth/register', undefined, {
      email: address,
      password: PASSWORD,
      role: p.role,
      locale: 'en',
      clientType: 'web',
      consent: CONSENT,
      ageConfirmed: true,
    });
    const session = await api('POST', 'auth/email/verify/code', undefined, {
      email: address,
      code: await verificationCode(address),
      clientType: 'web',
    });
    token = session.accessToken as string;
    did(`account ${address}`);
  }

  // The profile is born from an event, a moment after the account.
  const profile = await eventually(`the profile of ${address}`, async () => {
    try {
      return await api('GET', 'profiles/me', token!);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    }
  });
  if (profile.displayName !== p.name) {
    const [firstName, ...rest] = p.name.split(' ');
    await api('PATCH', 'profiles/me', token, {
      displayName: p.name,
      firstName,
      lastName: rest.join(' '),
      uiLocale: 'en',
      timezone: 'Europe/Oslo',
    });
    did(`name ${p.name}`);
  }
  if (p.role === 'tutor') await tutorProfile(p, token);
  return { ...p, id: userIdOf(token), token };
}

/** Without it the web sends a tutor to the questionnaire instead of the workspace. */
async function tutorProfile(p: Person, token: string): Promise<void> {
  try {
    await api('GET', 'profiles/me/tutor', token);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
    await api('POST', 'profiles/me/tutor', token, {
      yearsOfExperience: 6,
      teachingLanguages: [{ code: 'nb', proficiency: 'NATIVE' }],
    });
    did(`tutor profile of ${p.name}`);
  }
}

// --- Tariffs ----------------------------------------------------------------------------------

let adminTokenValue: string | undefined;
const adminToken = () =>
  (adminTokenValue ??= execFileSync(ADMIN_TOKEN_SH, [ADMIN_EMAIL], { encoding: 'utf8' }).trim());

async function plan(type: 'workspace' | 'user', id: string, planCode: string): Promise<void> {
  const url = `admin/subscriptions/accounts/${type}/${id}`;
  // The payer's account is born from `school.created` / `auth.user.registered`.
  const current = await eventually(`the billing account of ${type} ${id}`, async () => {
    try {
      return await api('GET', url, adminToken());
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    }
  });
  if (current.subscription?.planCode === planCode) return;
  await api('PUT', `${url}/subscription`, adminToken(), {
    planCode,
    status: 'active',
    reason: REASON,
  });
  did(`tariff ${planCode} for ${type} ${id}`);
}

// --- Schools and groups -----------------------------------------------------------------------

const list = (res: any): any[] => (Array.isArray(res) ? res : (res?.items ?? res?.data ?? []));

async function school(owner: Account): Promise<string> {
  const mine = list(await api('GET', 'schools', owner.token));
  const found = mine.find((s) => s.name === SCHOOL.name);
  if (found) return found.id ?? found.schoolId;
  const created = await api('POST', 'schools', owner.token, {
    ...SCHOOL,
    description: 'A small Norwegian language school for adults. Demo data: every person is made up.',
    city: 'Bergen',
    type: 'HYBRID',
  });
  did(`school ${SCHOOL.name}`);
  return created.id ?? created.schoolId;
}

async function member(schoolId: string, owner: Account, who: Account, role: 'TEACHER' | 'STUDENT') {
  const members = list(await api('GET', `schools/${schoolId}/members?limit=200`, owner.token));
  if (members.some((m) => m.userId === who.id)) return;
  await api('POST', `schools/${schoolId}/members`, owner.token, { userId: who.id, role });
  did(`${role.toLowerCase()} ${who.name}`);
}

async function group(schoolId: string, owner: Account, name: string, extra: object): Promise<string> {
  const groups = list(await api('GET', `schools/${schoolId}/groups`, owner.token));
  const found = groups.find((g) => g.name === name);
  if (found) return found.id;
  const created = await api('POST', `schools/${schoolId}/groups`, owner.token, { name, ...extra });
  did(`group ${name}`);
  return created.id ?? created.groupId;
}

async function fillGroup(
  schoolId: string,
  owner: Account,
  groupId: string,
  teacher: Account | null,
  students: Account[],
) {
  const url = `schools/${schoolId}/groups/${groupId}`;
  const detail = await api('GET', url, owner.token);
  const has = (rows: unknown, userId: string) => JSON.stringify(rows ?? []).includes(userId);
  if (teacher && !has(detail.teachers, teacher.id)) {
    await api('POST', `${url}/teachers`, owner.token, { userId: teacher.id, role: 'primary' });
    did(`teacher ${teacher.name} → ${detail.name}`);
  }
  for (const student of students) {
    if (has(detail.members ?? detail.students, student.id)) continue;
    await api('POST', `${url}/members`, owner.token, { userId: student.id });
    did(`student ${student.name} → ${detail.name}`);
  }
}

async function aiSettings(schoolId: string, owner: Account) {
  const precheck = await api('GET', `schools/${schoolId}/ai-precheck`, owner.token);
  if (!precheck.enabled) {
    await api('PUT', `schools/${schoolId}/ai-precheck`, owner.token, {
      enabled: true,
      perExerciseLimit: 3,
      perLearnerMonthlyCredits: 300,
    });
    did('AI pre-check on');
  }
  const assistant = await api('GET', `schools/${schoolId}/assistant-access`, owner.token);
  if (assistant.mode !== 'all_students') {
    await api('PUT', `schools/${schoolId}/assistant-access`, owner.token, {
      mode: 'all_students',
      groupIds: [],
      studentIds: [],
    });
    did('assistant open to all students');
  }
}

// --- Timetable and journal --------------------------------------------------------------------

const today = () => new Date().toISOString().slice(0, 10);

async function course(schoolId: string, owner: Account, groupId: string) {
  const url = `schools/${schoolId}/groups/${groupId}`;
  const detail = await api('GET', url, owner.token);
  if (detail.courseId !== COURSE_ID || !detail.endDate?.startsWith(TERM.endDate)) {
    await api('PATCH', url, owner.token, { courseId: COURSE_ID, ...TERM });
    did(`course and term → ${detail.name}`);
  }
  if (detail.status === 'draft') {
    await api('POST', `${url}/publish`, owner.token);
    did(`publish ${detail.name}`);
  }
}

/** Puts the weekly pattern on a group that has none; the sessions follow from it. */
async function timetable(schoolId: string, owner: Account, groupId: string, slots: object[]) {
  const url = `scheduling/schools/${schoolId}/groups/${groupId}`;
  if (list(await api('GET', `${url}/slots`, owner.token)).length) return;
  await api('PUT', `${url}/slots`, owner.token, { slots });
  did(`timetable of group ${groupId}`);
}

/** The course's units as the group's plan, and the sessions stitched to them. */
async function teachingPlan(schoolId: string, owner: Account, groupId: string) {
  const url = `scheduling/groups/${groupId}/curriculum`;
  const current = await api('GET', url, owner.token).catch((error) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
  if (current?.units?.length) return;

  const course = await api('GET', `containers/${COURSE_ID}`, owner.token);
  const versionId = course.currentPublishedVersionId;
  const items = list(await api('GET', `containers/${COURSE_ID}/versions/${versionId}/items`, owner.token));
  const units = [];
  for (const item of items) {
    const unit = await api('GET', `containers/${item.itemId}`, owner.token);
    units.push({
      title: unit.title,
      contentUnitId: item.itemId,
      plannedSessions: 2,
      requiredLevel: 'B1',
    });
  }
  await api('PUT', url, owner.token, { targetWeeklyHours: 3, units });
  await api('POST', `scheduling/schools/${schoolId}/groups/${groupId}/sessions/regenerate`, owner.token);
  did(`teaching plan of ${units.length} units → group ${groupId}`);
}

const sessionsOf = async (schoolId: string, owner: Account, groupId: string): Promise<any[]> =>
  list(await api('GET', `scheduling/schools/${schoolId}/groups/${groupId}/sessions`, owner.token));

/** The one SQL statement of this script: moves a group's sessions back by whole weeks. */
function shiftBack(groupId: string, days: number) {
  if (!/^[0-9a-f-]{36}$/.test(groupId) || !Number.isInteger(days) || days % 7 !== 0) {
    throw new Error(`refusing to shift ${groupId} by ${days} days`);
  }
  execFileSync(
    'docker',
    ['exec', '-i', POSTGRES, 'sh', '-c', 'psql -U "$POSTGRES_USER" -d scheduling_db -v ON_ERROR_STOP=1'],
    { input: `UPDATE lessons SET date = date - ${days} WHERE group_id = '${groupId}';\n`, stdio: ['pipe', 'ignore', 'inherit'] },
  );
}

/** Gives a freshly laid timetable its past: the first session lands in the first week of the term. */
async function history(schoolId: string, owner: Account, groupId: string) {
  const sessions = await sessionsOf(schoolId, owner, groupId);
  if (!sessions.length) throw new Error(`no sessions were planned for group ${groupId}`);
  if (sessions.some((s) => s.date < today())) return;
  const first = sessions.map((s) => s.date).sort()[0]!;
  const gap = (Date.parse(first) - Date.parse(TERM.startDate)) / 86_400_000;
  const days = Math.floor(gap / 7) * 7;
  if (days <= 0) return;
  shiftBack(groupId, days);
  did(`sessions of group ${groupId} moved back ${days} days`);
}

/**
 * The planner closes every unit with a checkpoint, and this course has one lesson a unit — every
 * second evening would be a test. Every sixth stays one; the others are ordinary lessons.
 */
async function fewerTests(schoolId: string, owner: Account, groupId: string) {
  const sessions = (await sessionsOf(schoolId, owner, groupId)).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  let changed = 0;
  for (const [index, s] of sessions.entries()) {
    if (s.type !== 'exam' || (index + 1) % 6 === 0) continue;
    if (s.scores?.length) await api('PUT', `scheduling/sessions/${s.id}/scores`, owner.token, { scores: [] });
    await api('PATCH', `scheduling/sessions/${s.id}`, owner.token, { type: 'lesson' });
    changed++;
  }
  if (changed) did(`${changed} checkpoints of group ${groupId} are ordinary lessons`);
}

/** What happened on the evenings already past: taught ones with a note, holidays cancelled. */
async function journal(
  schoolId: string,
  owner: Account,
  groupId: string,
  students: Account[],
  entries: { attendance: number; note: string }[],
) {
  const past = (await sessionsOf(schoolId, owner, groupId))
    .filter((s) => s.date < today())
    .sort((a, b) => a.date.localeCompare(b.date));
  const holiday = (s: any) => s.date >= HOLIDAYS_FROM;
  for (const s of past.filter((p) => holiday(p) && p.status === 'scheduled')) {
    await api('PATCH', `scheduling/sessions/${s.id}`, owner.token, {
      status: 'cancelled',
      note: 'Juleferie.',
    });
    did(`cancelled ${s.date}`);
  }
  const taught = past.filter((s) => !holiday(s));
  // A checkpoint evening records marks, not attendance.
  const lessons = taught.filter((s) => s.type !== 'exam');
  for (const s of taught) {
    const entry =
      s.type === 'exam' ? { note: 'Liten prøve på enheten.' } : entries[lessons.indexOf(s)];
    if (!entry || (s.status === 'held' && s.note === entry.note)) continue;
    await api('PATCH', `scheduling/sessions/${s.id}`, owner.token, { status: 'held', ...entry });
    did(`held ${s.date}`);
  }
  for (const [n, exam] of taught.filter((s) => s.type === 'exam').entries()) {
    if (exam.scores?.length) continue;
    await api('PUT', `scheduling/sessions/${exam.id}/scores`, owner.token, {
      scores: students.map((student, i) => ({
        studentId: student.id,
        score: Math.min(100, MARKS[i]! + n * 3),
      })),
    });
    did(`marks of ${exam.date}`);
  }
}

// --- What the learners have done --------------------------------------------------------------

const ENGINE = process.env.ENGINE ?? 'http://localhost:3006';

const internalToken = () =>
  (process.env.INTERNAL_SERVICE_TOKEN ??
    /^INTERNAL_SERVICE_TOKEN=(.*)$/m.exec(readFileSync(path.resolve(HERE, '../.env.dev'), 'utf8'))![1]!).trim();

interface Exercise {
  id: string;
  code: string;
  content: any;
  expected: any;
}

const MACHINE = ['multiple_choice', 'multiple_choice_group', 'word_bank_gap_fill', 'match_pairs'];

/** The course's exercises, unit by unit, as their author reads them (the platform admin may). */
async function courseExercises(): Promise<{ units: Exercise[][]; words: { listId: string }[] }> {
  const course = await api('GET', `containers/${COURSE_ID}`, adminToken());
  const itemsOf = async (id: string, version: string) =>
    list(await api('GET', `containers/${id}/versions/${version}/items`, adminToken()));
  const templates = new Map<string, string>(
    list(await api('GET', 'exercise-templates', adminToken())).map((t) => [t.id, t.code]),
  );
  const units: Exercise[][] = [];
  const words: { listId: string }[] = [];
  for (const item of (await itemsOf(COURSE_ID, course.currentPublishedVersionId)).slice(0, 5)) {
    const unit = await api('GET', `containers/${item.itemId}`, adminToken());
    const exercises: Exercise[] = [];
    for (const child of await itemsOf(unit.id, unit.currentPublishedVersionId)) {
      if (child.itemType === 'vocabulary_list') words.push({ listId: child.itemId });
      if (child.itemType !== 'exercise') continue;
      const e = await api('GET', `exercises/${child.itemId}/answers`, adminToken());
      const code = e.templateCode ?? templates.get(e.exerciseTemplateId);
      exercises.push({ id: e.id, code: code!, content: e.content, expected: e.expectedAnswers });
    }
    units.push(exercises);
  }
  return { units, words };
}

/** A fixed choice per person and question, so that every run would answer the same way. */
const misses = (who: string, what: string, rate: number) =>
  createHash('sha1').update(`${who}|${what}`).digest().readUInt16BE(0) % 100 < rate;

function answerOf(e: Exercise, who: string, rate: number): object {
  const miss = (what: string) => misses(who, `${e.id}|${what}`, rate);
  const { content, expected } = e;
  switch (e.code) {
    case 'multiple_choice':
      return {
        answers: content.questions.map((q: any) => {
          const right = expected.questions[q.id].correctOptionId;
          const wrong = q.options.find((o: any) => o.id !== right)?.id;
          return { questionId: q.id, optionId: miss(q.id) ? wrong : right, attempt: 1 };
        }),
      };
    case 'multiple_choice_group': {
      const all = [...new Set(Object.values<any>(expected.rows).map((r) => r.answer))];
      const answers = Object.fromEntries(
        content.rows.map((row: any) => {
          const right = expected.rows[row.id].answer;
          return [row.id, miss(row.id) ? (all.find((a) => a !== right) ?? right) : right];
        }),
      );
      return { answers, attempt: 1, locked: [] };
    }
    case 'word_bank_gap_fill': {
      const gaps = content.sentences.flatMap((line: any) => {
        const tokens = line.text.split(/\s+/);
        return line.gaps.map((i: number) => ({
          gapKey: `${line.id}#${i}`,
          word: tokens[i].replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''),
        }));
      });
      // A wrong gap takes the word of the next one, as a learner would.
      return {
        placements: gaps.map((g: any, i: number) =>
          miss(g.gapKey) ? { gapKey: g.gapKey, word: gaps[(i + 1) % gaps.length].word } : g,
        ),
      };
    }
    case 'match_pairs': {
      const pairs = content.pairs;
      return {
        placements: pairs.map((pair: any, i: number) => ({
          pairId: pair.id,
          rightId: miss(pair.id) ? pairs[(i + 1) % pairs.length].rightId : pair.rightId,
        })),
      };
    }
    default:
      throw new Error(`no way to answer ${e.code}`);
  }
}

const attemptsOf = async (who: Account, exerciseId: string): Promise<any[]> =>
  list(await api('GET', `exercises/${exerciseId}/attempts`, who.token));

/** Hands an exercise in unless this person already has; answers whether it did. */
async function handIn(
  who: Account,
  exerciseId: string,
  submittedAnswer: object,
  seconds: number,
) {
  if ((await attemptsOf(who, exerciseId)).some((a) => a.status !== 'IN_PROGRESS')) return false;
  const url = `exercises/${exerciseId}/attempts`;
  // An attempt a broken run left open is the one to hand in.
  const started = await api('POST', url, who.token, { language: 'nb' }).catch((error) => {
    if (error instanceof ApiError && error.status === 409) {
      const { attemptId } = JSON.parse(error.body);
      if (attemptId) return { attemptId };
    }
    throw error;
  });
  await api('POST', `${url}/${started.attemptId}/submit`, who.token, {
    submittedAnswer,
    timeSpentSeconds: seconds,
    locale: 'en',
  });
  return true;
}

/** `units` whole units of reading exercises, and the grammar unit for those who reached it. */
async function practise(who: Account, units: Exercise[][], upTo: number, rate: number, grammar: boolean) {
  let handed = 0;
  for (const [index, unit] of units.entries()) {
    const wanted = index < upTo || (grammar && index === 4);
    if (!wanted) continue;
    for (const e of unit.filter((x) => MACHINE.includes(x.code))) {
      // The grammar unit is where people slip more.
      const slips = index === 4 ? rate + 15 : rate;
      const answer = answerOf(e, who.key, slips);
      if (await handIn(who, e.id, answer, 60 + handed * 7)) handed++;
    }
  }
  if (handed) did(`${handed} exercises handed in by ${who.name}`);
}

// --- Essays and the teacher's marks -------------------------------------------------------------

const PROFILE_ESSAY = '6db2a0d6-c275-50d9-b8fc-70b966a7dc91';
const GRAMMAR_ESSAY = 'aaa088c5-d535-5838-b05b-c10f9f1e0970';

const ESSAYS: Record<string, { text: string; comment: string; atoms: string[] }> = {
  'student-1': {
    text: 'Jeg er utvikler med fem års erfaring. Nå jeg bor i Bergen og søker jobb i et norsk team. Jeg kan Python, SQL og Git. Jeg liker å jobbe sammen med andre, fordi jeg lærer ikke så mye alene. Jeg er interessert i lære mer om skytjenester.',
    comment: 'God og konkret profil. Se på ordstillingen etter «nå» og i setningen med «fordi», og husk «å» etter preposisjon.',
    atoms: ['nb:word-order.inversion', 'nb:word-order.subordinate-adverb', 'nb:infinitive.after-preposition'],
  },
  'student-2': {
    text: 'Jeg jobber som systemadministrator i seks år. I forrige jobb jeg hadde ansvar for servere og backup. Jeg kan Linux og Bash godt. Jeg er vant til å jobbe selvstendig, og jeg liker å hjelpe kollegaer når de ikke forstår noe.',
    comment: 'Tydelig og nøktern. Etter «I forrige jobb» kommer verbet først.',
    atoms: ['nb:word-order.inversion'],
  },
  'student-3': {
    text: 'Jeg er testutvikler med tre års erfaring fra et konsulentselskap. Jeg har erfaring med C#, SQL og automatiske tester. Jeg trives i smidige team. Jeg vil gjerne jobbe et sted der folk spør hvis de er ikke sikre.',
    comment: 'Fin tekst. «hvis de ikke er sikre» – «ikke» står foran verbet i leddsetningen.',
    atoms: ['nb:word-order.subordinate-adverb'],
  },
  'student-4': {
    text: 'Jeg har studert informatikk og nå jeg søker min første jobb. Jeg kan JavaScript og litt Docker. Jeg er god til samarbeide, og jeg gir ikke opp når noe virker ikke.',
    comment: 'Bra start. Vi øver mer på ordstilling og på «å» etter preposisjon.',
    atoms: ['nb:word-order.inversion', 'nb:infinitive.after-preposition', 'nb:word-order.subordinate-adverb'],
  },
  'student-5': {
    text: 'Jeg er frontendutvikler og har jobbet med React i fire år. Jeg liker å lage løsninger som er enkle å bruke. I fritiden lærer jeg norsk, og jeg håper at jeg kan snart bruke det på jobb.',
    comment: '',
    atoms: [],
  },
};
/** Whose essay is left in the queue: the review screen needs something to show. */
const UNREVIEWED = ['student-5'];

async function aiSwitch(schoolId: string, aiEnabled: boolean) {
  await api('PUT', `admin/ai/payer-policies/workspace/${schoolId}`, adminToken(), {
    aiEnabled,
    allowedRegions: null,
    reason: REASON,
  });
}

async function essays(schoolId: string, students: Account[]) {
  const written: { student: Account; exerciseId: string }[] = [];
  for (const student of students) {
    if (!ESSAYS[student.key]) continue;
    // The grammar chapter's essay for two of them: a second kind of row in the queue.
    for (const exerciseId of student.key === 'student-3' ? [PROFILE_ESSAY, GRAMMAR_ESSAY] : [PROFILE_ESSAY]) {
      written.push({ student, exerciseId });
    }
  }
  const missing = [];
  for (const row of written) {
    if (!(await attemptsOf(row.student, row.exerciseId)).some((a) => a.status !== 'IN_PROGRESS')) missing.push(row);
  }
  if (missing.length) {
    await aiSwitch(schoolId, false);
    try {
      for (const { student, exerciseId } of missing) {
        await handIn(student, exerciseId, { text: ESSAYS[student.key]!.text }, 900);
        did(`essay by ${student.name}`);
      }
      // The drafting agent reads the hand-in from a queue: let it be refused before AI is back.
      await sleep(15_000);
    } finally {
      await aiSwitch(schoolId, true);
    }
  }
  return written;
}

async function review(teacher: Account, written: { student: Account; exerciseId: string }[]) {
  for (const { student, exerciseId } of written) {
    if (UNREVIEWED.includes(student.key)) continue;
    const attempt = (await attemptsOf(student, exerciseId)).find((a) => a.status === 'ROUTED_FOR_REVIEW');
    if (!attempt) continue;
    const essay = ESSAYS[student.key]!;
    const key = (await api('GET', `exercises/${exerciseId}/answers`, adminToken())).expectedAnswers;
    const res = await fetch(`${ENGINE}/api/v1/internal/attempts/${attempt.id ?? attempt.attemptId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-token': internalToken() },
      body: JSON.stringify({
        reviewerId: teacher.id,
        outcome: 'approved_comment',
        comment: essay.comment,
        rubricMarks: Object.fromEntries(Object.keys(key.rubric ?? {}).map((id, i) => [id, i ? 2 : 3])),
        flaggedAtoms: essay.atoms.map((atomId) => ({ atomType: 'grammar_rule_atom', atomId })),
      }),
    });
    if (!res.ok) throw new ApiError(`review of ${student.name}`, res.status, await res.text());
    did(`review of ${student.name}'s essay`);
  }
}

// --- The learner on their own ------------------------------------------------------------------

async function selfStudy(learner: Account, units: Exercise[][], words: { listId: string }[]) {
  const enrolled = list(await api('GET', 'enrollments', learner.token));
  if (!enrolled.some((e) => e.containerId === COURSE_ID)) {
    await api('POST', 'enrollments', learner.token, { containerId: COURSE_ID });
    did('the learner takes the course');
  }
  await practise(learner, units, 2, 20, false);

  const kept = await api('GET', 'personal-vocabulary?translationLanguage=en', learner.token);
  if (list(kept).length >= 14) return;
  let added = 0;
  for (const { listId } of words.slice(0, 2)) {
    const items = list(await api('GET', `vocabulary-lists/${listId}/items?limit=100`, adminToken()));
    for (const item of items.slice(0, 7)) {
      const res = await api('POST', 'personal-vocabulary', learner.token, {
        targetLanguage: 'nb',
        translationLanguage: 'en',
        surfaceForm: item.word,
        vocabularyItemId: item.id,
      });
      if (res.created) added++;
    }
  }
  if (added) did(`${added} words kept by ${learner.name}`);
}

// --- The tutor's own course ---------------------------------------------------------------------

const TUTOR_COURSE = 'Norsk til kaffen';

async function tutorCourse(tutor: Account, soloId: string) {
  const mine = list(await api('GET', `containers?ownerSchoolId=${soloId}&limit=50`, tutor.token));
  if (mine.some((c) => c.title === TUTOR_COURSE)) return;
  const base = {
    targetLanguage: 'nb',
    difficultyLevel: 'B1',
    visibility: 'school_private',
    ownerSchoolId: soloId,
  };
  const container = (containerType: string, title: string) =>
    api('POST', 'containers', tutor.token, {
      ...base,
      containerType,
      title,
      accessTier: 'free_within_school',
      baseLanguage: 'en',
    });
  const draftOf = async (id: string) =>
    list(await api('GET', `containers/${id}/versions`, tutor.token)).find((v) => v.status === 'draft').id;
  const publish = async (id: string) =>
    api('POST', `containers/${id}/versions/${await draftOf(id)}/publish`, tutor.token, {});

  // A unit a broken run left behind is reused.
  const unit =
    mine.find((c) => c.title === 'Småprat på jobben') ?? (await container('module', 'Småprat på jobben'));
  const itemsUrl = `containers/${unit.id}/versions/${await draftOf(unit.id)}/items`;
  let [exerciseId] = list(await api('GET', itemsUrl, tutor.token)).map((item) => item.itemId);
  if (!exerciseId) {
    const templates = list(await api('GET', 'exercise-templates', tutor.token));
    const exercise = await api('POST', 'exercises', tutor.token, {
      ...base,
      exerciseTemplateId: templates.find((t) => t.code === 'multiple_choice').id,
      sourceLanguage: 'en',
      content: {
        title: 'Småprat ved kaffemaskinen',
        settings: { retry: 'one', layout: 'list', letters: true, shuffle: true, progress: true, instant: false },
        questions: [
          {
            id: 'q1',
            kind: 'grammar',
            stem: 'Har du hatt en fin ___?',
            context: 'Mandag morgen',
            options: [
              { id: 'a', text: 'helg', fixed: false },
              { id: 'b', text: 'hytte', fixed: false },
              { id: 'c', text: 'time', fixed: false },
            ],
          },
          {
            id: 'q2',
            kind: 'grammar',
            stem: 'Skal du ha en kopp kaffe? – Ja ___!',
            context: 'Ved kaffemaskinen',
            options: [
              { id: 'a', text: 'takk', fixed: false },
              { id: 'b', text: 'vær så god', fixed: false },
              { id: 'c', text: 'unnskyld', fixed: false },
            ],
          },
        ],
      },
      expectedAnswers: {
        questions: {
          q1: { correctOptionId: 'a', why: '«Fin helg» er det vanlige spørsmålet på mandag.', options: {} },
          q2: { correctOptionId: 'a', why: '«Ja takk» når du sier ja til et tilbud.', options: {} },
        },
      },
    });
    exerciseId = exercise.id ?? exercise.exerciseId;
    await api('POST', itemsUrl, tutor.token, { itemType: 'exercise', itemId: exerciseId });
  }
  await api('POST', `exercises/${exerciseId}/instructions`, tutor.token, {
    instructionText: 'Choose the word that fits.',
  });
  await publish(unit.id);
  const course = await container('course', TUTOR_COURSE);
  await api('POST', `containers/${course.id}/versions/${await draftOf(course.id)}/items`, tutor.token, {
    itemType: 'container',
    itemId: unit.id,
  });
  await publish(course.id);
  did(`the tutor's course «${TUTOR_COURSE}»`);
}

// --- What the screenshots show, in English and Norwegian (OQ-231) ------------------------------

const LESSON_1A = '4b655ec0-9839-50bd-ab23-d0d29a467782';

/** The words the learner keeps: [English, Norwegian]. */
const WORDS: Record<string, [string, string]> = {
  'backend-utvikler': ['backend developer', 'en som programmerer serverdelen av et system'],
  hjemmekontor: ['home office, remote work', 'en arbeidsplass hjemme'],
  netthandelsløsning: ['e-commerce solution', 'et system for å selge varer på nett'],
  'fordelt (på)': ['divided (into)', 'delt mellom flere grupper eller steder'],
  smidig: ['agile, flexible', 'i korte steg, og lett å endre underveis'],
  grunnleggende: ['basic, fundamental', 'det viktigste, som alt annet bygger på'],
  relasjonsdatabase: ['relational database', 'en database med tabeller som er koblet sammen'],
  arbeidsflyt: ['workflow', 'rekkefølgen en jobb blir gjort i'],
  profiltekst: ['profile summary (in a CV)', 'en kort tekst øverst i CV-en om hvem du er'],
  kulepunkt: ['bullet point', 'en linje i en liste, med en prikk foran'],
  forespørsel: ['request', 'et spørsmål om å få noe eller få noe gjort'],
  håndtere: ['to handle', 'å ta seg av og løse'],
  strukturere: ['to structure', 'å sette noe i en klar orden'],
  søknadsbrev: ['cover letter', 'brevet der du forteller hvorfor du søker jobben'],
  overdrive: ['to exaggerate', 'å få noe til å virke større enn det er'],
};

/** The instructions of the exercises a frame can show: [English, Norwegian]. */
const INSTRUCTIONS: Record<string, [string, string]> = {
  'b4bce0d0-370c-545d-b9e8-740298828c93': [
    'Listen to text 1A (without reading it) and answer the questions.',
    'Hør på tekst 1A (uten å lese) og svar på spørsmålene.',
  ],
  '5eefee00-1008-58f7-9ac5-936ceeed9777': [
    'Choose the meaning of the word from text 1A.',
    'Velg hva ordet fra tekst 1A betyr.',
  ],
  'f6ae9653-dec2-59f8-87f4-59d64bed302c': [
    'True or false? Answer from text 1A.',
    'Riktig eller galt? Svar ut fra tekst 1A.',
  ],
  'ff3bdfea-3104-5a75-8f82-11fc6a3eea4a': [
    'Put the right word from the bank into each gap.',
    'Sett inn riktig ord fra ordbanken.',
  ],
  [PROFILE_ESSAY]: [
    'Write a short profile for your CV (40–60 words).',
    'Skriv en kort profiltekst til CV-en (40–60 ord).',
  ],
};

/** English under the paragraphs of text 1A, in the order of the text. */
const LESSON_1A_ENGLISH = [
  'Taras has worked as a backend developer for five years, the last two from home for a foreign company. Now he lives in Norway and would like to work locally — both to get better at Norwegian and to be part of a real team again. One evening he is scrolling through job ads on Finn.no. Suddenly he stops.',
  'Backend developer wanted at Nordly Tech AS. Nordly Tech makes e-commerce solutions for Norwegian and Nordic companies. We are fifteen developers in three teams, working with Scrum. We are now looking for a backend developer for our team in Oslo.',
  'Taras reads the ad three times. He has exactly the experience they ask for, and he likes that the company mentions a flat structure and flexible hours. The only thing he is a little unsure about is the requirement of Norwegian at B1 level.',
  'He calls his friend Erik, who already works at a Norwegian IT company.',
  'Taras: I would like to apply for a position, but I don’t know if my Norwegian is good enough.',
  'Erik: Apply anyway! B1 means you can manage in everyday conversations — and you can. And remember: it is fine to ask if there is something you don’t understand.',
  'Taras: But my application has to be written in proper Norwegian, doesn’t it?',
  'Erik: Yes, but it does not have to be perfect. Writing without mistakes is hard for many Norwegians too. What matters is that it is clear and shows who you are. I can read through it for you afterwards.',
  'Taras accepts the help and decides to start on the application that same evening.',
];

async function frameWords(listIds: string[]) {
  let added = 0;
  for (const listId of listIds) {
    const items = list(await api('GET', `vocabulary-lists/${listId}/items?limit=100`, adminToken()));
    for (const item of items) {
      const texts = WORDS[item.word];
      if (!texts) continue;
      const url = `vocabulary-lists/${listId}/items/${item.id}/translations`;
      for (const [lang, primaryTranslation] of [['en', texts[0]], ['nb', texts[1]]] as const) {
        const shown = await api('GET', `vocabulary-lists/${listId}/items/${item.id}`, adminToken());
        if (shown.translations?.some((t: any) => t.language === lang)) continue;
        await api('PUT', `${url}/${lang}`, adminToken(), { primaryTranslation });
        added++;
      }
    }
  }
  if (added) did(`${added} word translations`);
}

async function frameInstructions() {
  for (const [exerciseId, texts] of Object.entries(INSTRUCTIONS)) {
    const url = `exercises/${exerciseId}/instructions`;
    const has = list(await api('GET', url, adminToken()));
    for (const [instructionLanguage, instructionText] of [['en', texts[0]], ['nb', texts[1]]] as const) {
      if (has.some((i) => i.instructionLanguage === instructionLanguage)) continue;
      await api('POST', url, adminToken(), { instructionLanguage, instructionText });
      did(`instruction (${instructionLanguage}) of exercise ${exerciseId.slice(0, 8)}`);
    }
  }
}

/** Text 1A explained in English: the same body, the same words marked, English under it. */
async function frameLesson() {
  const base = `lessons/${LESSON_1A}/variants`;
  const variants = list(await api('GET', base, adminToken()));
  const source = variants.find((v) => v.explanationLanguage === 'ru');
  let variant = variants.find((v) => v.explanationLanguage === 'en');
  const url = () => `${base}/${variant.id}`;
  if (!variant) {
    const full = await api('GET', `${base}/${source.id}`, adminToken());
    variant = await api('POST', base, adminToken(), {
      explanationLanguage: 'en',
      minLevel: full.minLevel,
      maxLevel: full.maxLevel,
      displayTitle: full.displayTitle,
      bodyMarkdown: full.bodyMarkdown,
    });
    variant.id ??= variant.variantId;
    did('English variant of text 1A');
  }

  const marked = new Set(
    list(await api('GET', `${url()}/glossary-marks`, adminToken())).map((m) => m.vocabularyItemId),
  );
  for (const mark of list(await api('GET', `${base}/${source.id}/glossary-marks`, adminToken()))) {
    if (marked.has(mark.vocabularyItemId)) continue;
    await api('POST', `${url()}/glossary-marks`, adminToken(), {
      vocabularyItemId: mark.vocabularyItemId,
    });
    did(`word marked in the English text`);
  }
  if (!list(await api('GET', `${url()}/spans`, adminToken())).length) {
    for (const span of list(await api('GET', `${base}/${source.id}/spans`, adminToken()))) {
      const { paragraphIndex, charStart, charEnd, kind, refId, note } = span;
      await api('POST', `${url()}/spans`, adminToken(), {
        paragraphIndex,
        charStart,
        charEnd,
        kind,
        ...(refId && { refId }),
        ...(note && { note }),
      });
      did(`span in the English text`);
    }
  }

  const paragraphs = list(await api('GET', `${url()}/paragraphs`, adminToken()));
  if (!paragraphs[0]?.translation) {
    await api('POST', `${url()}/paragraphs`, adminToken(), {
      translations: LESSON_1A_ENGLISH.map((translation, paragraphIndex) => ({
        paragraphIndex,
        translation,
      })),
    });
    did('English paragraphs of text 1A');
  }
  if (variant.status !== 'published') {
    await api('POST', `${url()}/publish`, adminToken(), {});
    did('English variant published');
  }
}

// --- The lone learner's essay, to check by themselves -------------------------------------------

const LEARNER_ESSAY =
  'Backend-utvikler med fire års erfaring med Python og SQL. Har laget API-er for en nettbutikk ' +
  'og rettet feil i eldre kode. Bruker Git hver dag. Liker å jobbe i et lite team, spørre når ' +
  'noe er uklart og dele det jeg har lært. Nå vil jeg jobbe på norsk.';

/**
 * Handed in for the self-check screen. The learner's plan includes advice from a model, which is a
 * paid call: for the hand-in they are moved to the free plan and their AI is switched off.
 */
async function selfCheck(learner: Account) {
  if ((await attemptsOf(learner, PROFILE_ESSAY)).some((a) => a.status !== 'IN_PROGRESS')) return;
  const aiSwitchOf = (aiEnabled: boolean) =>
    api('PUT', `admin/ai/payer-policies/user/${learner.id}`, adminToken(), {
      aiEnabled,
      allowedRegions: null,
      reason: REASON,
    });
  await aiSwitchOf(false);
  await plan('user', learner.id, 'free_individual');
  try {
    // The rights reach the other services by an event.
    await sleep(8_000);
    await handIn(learner, PROFILE_ESSAY, { text: LEARNER_ESSAY }, 780);
    did(`essay by ${learner.name}, to check by themselves`);
    await sleep(8_000);
  } finally {
    await plan('user', learner.id, 'student_plus');
    await aiSwitchOf(true);
  }
}

// --- The run ----------------------------------------------------------------------------------

async function accounts(people: Person[]): Promise<Account[]> {
  const result: Account[] = [];
  for (const p of people) result.push(await account(p));
  return result;
}

async function main() {
  console.log('school');
  const owner = await account(OWNER);
  const teachers = await accounts(TEACHERS);
  const groupA = await accounts(GROUP_A);
  const groupB = await accounts(GROUP_B);
  const schoolId = await school(owner);
  await plan('workspace', schoolId, 'school');
  // The seat limit reaches organization-service by an event; before that the free plan's 5 hold.
  await eventually('the seat limit of the school tariff', async () => {
    const seats = await api('GET', `schools/${schoolId}/seats`, owner.token);
    return seats.limit === null || seats.limit >= 30 ? true : undefined;
  });
  await aiSettings(schoolId, owner);
  for (const t of teachers) await member(schoolId, owner, t, 'TEACHER');
  for (const s of [...groupA, ...groupB]) await member(schoolId, owner, s, 'STUDENT');
  const level = { mode: 'in_person', lang: 'nb', level: 'B1', ageBand: 'adults' };
  const a = await group(schoolId, owner, 'B1 Kveld', level);
  const b = await group(schoolId, owner, 'B1 Formiddag', level);
  await fillGroup(schoolId, owner, a, teachers[0]!, groupA);
  await fillGroup(schoolId, owner, b, teachers[1]!, groupB);
  for (const [groupId, slots] of [[a, SLOTS_A], [b, SLOTS_B]] as const) {
    await course(schoolId, owner, groupId);
    await timetable(schoolId, owner, groupId, [...slots]);
    await teachingPlan(schoolId, owner, groupId);
    await history(schoolId, owner, groupId);
    await fewerTests(schoolId, owner, groupId);
  }
  await journal(schoolId, owner, a, groupA, JOURNAL);
  await journal(schoolId, owner, b, groupB, JOURNAL_B);

  console.log('tutor');
  const tutor = await account(TUTOR);
  const workspace = await api('GET', 'tutoring/workspace', tutor.token);
  const soloId: string = workspace.schoolId ?? workspace.id;
  await plan('workspace', soloId, 'tutor_pro');
  for (const spec of TUTOR_GROUPS) {
    const pupils = await accounts(spec.students);
    for (const p of pupils) await member(soloId, tutor, p, 'STUDENT');
    const id = await group(soloId, tutor, spec.name, { mode: 'online', lang: 'nb', level: 'B1' });
    await fillGroup(soloId, tutor, id, null, pupils);
  }

  console.log('learner without a school');
  const learner = await account(SOLO_LEARNER);
  await plan('user', learner.id, 'student_plus');
  const intake = await api('GET', 'profiles/me/student/intake', learner.token);
  if (!intake.onboardingCompletedAt) {
    await api('PUT', 'profiles/me/student/intake', learner.token, {
      displayName: learner.name,
      uiLocale: 'en',
      explanationLanguage: 'en',
      nativeLanguage: 'uk',
      languages: [{ code: 'nb', level: 'B1', goals: [{ goal: 'work', goalDetail: 'it' }] }],
      interests: ['technology', 'nature'],
      dailyGoalMin: 20,
    });
    did('learner questionnaire');
  }
  // The reader picks the text's explanations by the native language: English for the screenshots.
  if ((await api('GET', 'profiles/me/student', learner.token)).nativeLanguage !== 'en') {
    await api('PATCH', 'profiles/me/student', learner.token, { nativeLanguage: 'en' });
    did('the learner reads explanations in English');
  }

  console.log('what they have done');
  const { units, words } = await courseExercises();
  const progress: [number, number, boolean][] = [
    [4, 5, true],
    [4, 18, true],
    [3, 8, true],
    [3, 35, true],
    [2, 15, false],
    [1, 45, false],
  ];
  for (const [i, student] of groupA.entries()) await practise(student, units, ...progress[i]!);
  for (const [i, student] of groupB.entries()) await practise(student, units, 3 - i, 15 + i * 10, i === 0);
  await review(teachers[0]!, await essays(schoolId, groupA));
  await selfStudy(learner, units, words);
  await tutorCourse(tutor, soloId);

  console.log('what the screenshots show');
  await frameWords(words.slice(0, 2).map((w) => w.listId));
  await frameInstructions();
  await frameLesson();
  await selfCheck(learner);

  console.log(made.length ? `\n${made.length} things made.` : '\nNothing to add: all of it is there.');
  console.log(JSON.stringify({ schoolId, groupA: a, groupB: b, soloId, learnerId: learner.id }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
