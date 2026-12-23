/**
 * Plan 101, session G6: links the Norwegian courses' grammar atoms to the platform catalogue.
 *
 * 1. Splits the five course atoms that covered two facts: creates the new atom and moves the
 *    exercise addresses (`NB_COURSE_ATOM_SPLITS`).
 * 2. Links every `GRAMMAR` atom to its catalogue key. The link announces
 *    `content.grammar_atom.address_changed`, and learning and analytics move what learners know.
 *    That move cannot be undone: dump `learning_db` and `analytics_db` first, and have both
 *    services running (they own the queues).
 *
 * Everything goes through the public API with the rule owners' accounts. Without `--apply` it
 * only reports. A second run with `--apply` changes nothing.
 *
 * Run from the repository root (the catalogue must be seeded):
 *   PLAN101_ACCOUNTS='a@x.com:password,b@x.com:password' \
 *     node --experimental-strip-types infrastructure/scripts/plan-101-link-atoms.mts [--apply]
 * `GATEWAY_URL` defaults to http://localhost.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  NB_COURSE_ATOM_LINKS,
  NB_COURSE_ATOM_SPLITS,
  NB_COURSE_ONLY_ATOMS,
  type CourseAtomSplit,
} from '../../services/content-service/prisma/data/grammar-atoms/nb-course-links.ts';

const APPLY = process.argv.includes('--apply');
const BASE = `${process.env.GATEWAY_URL ?? 'http://localhost'}/api/v1`;

/** The namespaces of the two editions of `norsk_it` (seed-norsk-it.ts). */
const NORSK_IT_NAMESPACES = [
  '5b8d3e61-7a2c-4f19-b6e4-0c9a1f3d7e28',
  'c4e7a912-3b5d-4f86-9e21-7d0b6a8f5c34',
];

/** Titles and notes of the `norsk_it` atoms live with the course data, not with the table. */
const NORSK_IT_ATOMS = Object.values(
  JSON.parse(
    readFileSync(
      new URL(
        '../../services/content-service/prisma/data/norsk-it/grammar-atoms.json',
        import.meta.url,
      ),
      'utf-8',
    ),
  ) as Record<string, { key: string; title: string; description: string }[]>,
).flat();

interface Rule {
  id: string;
  title: string;
}
interface Atom {
  id: string;
  key: string;
  title: string;
  description: string | null;
  track: 'grammar' | 'lexis';
  catalogAtomId: string | null;
}
interface Target {
  atomType: string;
  atomId: string;
  role: string;
  broken: string | null;
}
interface ExerciseTargets {
  items: { itemKey: string | null; targets: Target[] }[];
}

const counts = { created: 0, renamed: 0, addressed: 0, linked: 0, alreadyLinked: 0, kept: 0 };
const linkedKeys = new Set<string>();
const problems: string[] = [];

function uuidv5(name: string, namespace: string): string {
  const hash = createHash('sha1')
    .update(Buffer.from(namespace.replaceAll('-', ''), 'hex'))
    .update(name)
    .digest()
    .subarray(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function signIn(email: string, password: string) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, clientType: 'web' }),
  });
  if (!res.ok) throw new Error(`sign-in of ${email}: ${res.status}`);
  const { accessToken } = (await res.json()) as { accessToken: string };
  const userId = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()).sub;

  async function call<T>(method: string, path: string, body?: unknown): Promise<T | null> {
    const response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // The gateway answers 503 to a burst over its rate limit.
    if (response.status === 503) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return call<T>(method, path, body);
    }
    if (method === 'GET' && (response.status === 404 || response.status === 403)) return null;
    if (!response.ok) {
      throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    }
    const text = await response.text();
    return (text === '' ? null : JSON.parse(text)) as T | null;
  }

  return { email, userId: userId as string, call };
}

type Session = Awaited<ReturnType<typeof signIn>>;

/** The course a rule belongs to, by its title and atom keys; null for any other rule. */
function courseOf(rule: Rule, atoms: Atom[]): 'norsk_it' | 'norsk_b1' | null {
  const rows = NB_COURSE_ATOM_LINKS.filter((row) => row.rule === rule.title);
  const match = rows.filter((row) => atoms.some((atom) => atom.key === row.atom));
  return match.length > 0 ? match[0].course : null;
}

/** The exercise a split names: `norsk_it` by its key in either edition, `norsk_b1` by id. */
async function findExercise(
  session: Session,
  split: CourseAtomSplit,
  name: string,
  ruleAtomIds: Set<string>,
): Promise<{ id: string; targets: ExerciseTargets }> {
  const candidates =
    split.course === 'norsk_it'
      ? NORSK_IT_NAMESPACES.map((ns) => uuidv5(`exercise:${name}`, ns))
      : [name];
  const found: { id: string; targets: ExerciseTargets }[] = [];
  for (const id of candidates) {
    const targets = await session.call<ExerciseTargets>('GET', `/exercises/${id}/targets`);
    const ofThisRule = targets?.items.some((item) =>
      item.targets.some((target) => ruleAtomIds.has(target.atomId)),
    );
    if (targets && ofThisRule) found.push({ id, targets });
  }
  if (found.length !== 1) {
    throw new Error(`${name}: expected one exercise of the rule «${split.rule}», got ${found.length}`);
  }
  return found[0];
}

async function split(session: Session, rule: Rule, atoms: Atom[], row: CourseAtomSplit) {
  const from = atoms.find((atom) => atom.key === row.from);
  if (!from) throw new Error(`${rule.title}: atom «${row.from}» is gone`);

  const data = row.course === 'norsk_it' ? NORSK_IT_ATOMS : null;
  const newText = data?.find((a) => a.key === row.atom);
  const narrowed = data?.find((a) => a.key === row.from);

  let fresh = atoms.find((atom) => atom.key === row.atom);
  if (!fresh) {
    counts.created++;
    console.log(`  + atom «${row.atom}» (split off «${row.from}»)`);
    let id = `new:${row.atom}`;
    if (APPLY) {
      const created = await session.call<{ atomId: string }>(
        'POST',
        `/grammar-rules/${rule.id}/atoms`,
        {
          key: row.atom,
          title: newText?.title ?? row.title,
          description: newText?.description,
          track: 'grammar',
        },
      );
      id = created!.atomId;
    }
    fresh = {
      id,
      key: row.atom,
      title: row.title,
      description: null,
      track: 'grammar',
      catalogAtomId: null,
    };
    atoms.push(fresh);
  }

  const title = narrowed?.title ?? from.title;
  const description = narrowed?.description ?? row.narrowedNote ?? from.description ?? '';
  if (title !== from.title || description !== (from.description ?? '')) {
    counts.renamed++;
    console.log(`  ~ «${row.from}» narrows: ${title}`);
    if (APPLY) {
      await session.call('PATCH', `/grammar-rules/${rule.id}/atoms/${from.id}`, {
        title,
        description,
      });
    }
  }

  const ruleAtomIds = new Set(atoms.map((atom) => atom.id));
  const names = [
    ...row.exercises.move.map((name) => ({ name, how: 'move' as const })),
    ...row.exercises.add.map((name) => ({ name, how: 'add' as const })),
    ...row.exercises.drop.map((name) => ({ name, how: 'drop' as const })),
  ];
  for (const { name, how } of names) {
    const exercise = await findExercise(session, row, name, ruleAtomIds);
    for (const item of exercise.targets.items) {
      const old = item.targets.find((target) => target.atomId === from.id);
      if (!old) continue;
      const rest = item.targets.filter((target) => how === 'add' || target !== old);
      if (how !== 'drop' && !rest.some((target) => target.atomId === fresh.id)) {
        rest.push({ ...old, atomId: fresh.id });
      } else if (how === 'add') {
        continue;
      }
      // The write replaces the item's list, and refuses a list with a broken address in it.
      if (rest.some((target) => target.broken !== null)) {
        problems.push(`${name}: a broken address on item ${item.itemKey ?? '(whole)'}, not changed`);
        continue;
      }
      counts.addressed++;
      console.log(`  ${how} ${name} ${item.itemKey ?? ''}: «${row.from}» → «${row.atom}»`);
      if (APPLY) {
        await session.call('PUT', `/exercises/${exercise.id}/targets`, {
          itemKey: item.itemKey,
          targets: rest.map(({ atomType, atomId, role }) => ({ atomType, atomId, role })),
        });
      }
    }
  }
}

async function link(session: Session, course: string, rule: Rule, atoms: Atom[]) {
  const rows = [...NB_COURSE_ATOM_LINKS, ...NB_COURSE_ATOM_SPLITS].filter(
    (row) => row.course === course && row.rule === rule.title,
  );
  for (const atom of atoms) {
    const row = rows.find((r) => r.atom === atom.key);
    if (!row) {
      const only = NB_COURSE_ONLY_ATOMS.some(
        (r) => r.course === course && r.rule === rule.title && r.atom === atom.key,
      );
      if (only && atom.catalogAtomId === null) counts.kept++;
      else problems.push(`${rule.title}: «${atom.key}» is not in the table of links`);
      continue;
    }
    linkedKeys.add(row.catalogKey);
    if (atom.catalogAtomId === row.catalogKey) {
      counts.alreadyLinked++;
      continue;
    }
    // Somebody chose another key: changing it is the author's decision, not the script's.
    if (atom.catalogAtomId !== null) {
      problems.push(`${rule.title}: «${atom.key}» is linked to ${atom.catalogAtomId}, left as is`);
      continue;
    }
    counts.linked++;
    console.log(`  → «${atom.key}» = ${row.catalogKey}`);
    if (APPLY) {
      await session.call('PUT', `/grammar-rules/${rule.id}/atoms/${atom.id}/catalog-link`, {
        catalogAtomId: row.catalogKey,
      });
    }
  }
}

const accounts = (process.env.PLAN101_ACCOUNTS ?? '').split(',').filter(Boolean);
if (accounts.length === 0) throw new Error('PLAN101_ACCOUNTS=email:password[,email:password]');

console.log(APPLY ? 'Applying.' : 'Report only — nothing is written. Add --apply to write.');

const courseRules: { session: Session; course: string; rule: Rule; atoms: Atom[] }[] = [];
for (const account of accounts) {
  const colon = account.indexOf(':');
  const session = await signIn(account.slice(0, colon), account.slice(colon + 1));
  const rules = await session.call<{ items: Rule[]; total: number }>(
    'GET',
    `/grammar-rules?ownerUserId=${session.userId}&targetLanguage=nb&limit=100`,
  );
  if (!rules) throw new Error(`${session.email}: the rule list is refused`);
  if (rules.total > rules.items.length) throw new Error(`${session.email}: more than 100 rules`);
  for (const rule of rules.items) {
    const atoms = await session.call<Atom[]>('GET', `/grammar-rules/${rule.id}/atoms`);
    const course = atoms && courseOf(rule, atoms);
    if (atoms && course) courseRules.push({ session, course, rule, atoms });
  }
}

// Addresses first, links second: an old atom keeps its history, a new one starts with none.
for (const { session, course, rule, atoms } of courseRules) {
  const splits = NB_COURSE_ATOM_SPLITS.filter((s) => s.course === course && s.rule === rule.title);
  if (splits.length === 0) continue;
  console.log(`\n${course} · ${rule.title} (${session.email}) — splits`);
  for (const row of splits) await split(session, rule, atoms, row);
}
for (const { session, course, rule, atoms } of courseRules) {
  console.log(`\n${course} · ${rule.title} (${session.email})`);
  await link(session, course, rule, atoms);
}

console.log(
  `\n${courseRules.length} rules. Atoms created ${counts.created}, narrowed ${counts.renamed}; ` +
    `addresses changed ${counts.addressed}; linked ${counts.linked}, already linked ` +
    `${counts.alreadyLinked} (${linkedKeys.size} catalogue keys); kept in the course ${counts.kept}.`,
);
if (problems.length > 0) {
  console.log(`\nProblems:\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
}
