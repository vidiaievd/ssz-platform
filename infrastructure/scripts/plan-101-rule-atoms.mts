/**
 * Plan 101, session G9: gives the Norwegian rules that had no atoms their atoms, links them to
 * the platform catalogue and says what each exercise of those rules tests.
 *
 * The decisions are data — `prisma/data/grammar-atoms/nb-rule-atoms.json` in content-service: every
 * exercise of the pools is either addressed or skipped with a reason. This script only applies them,
 * through the public API with the rule owners' accounts. Without `--apply` it only reports, and a
 * second run with `--apply` changes nothing. What an author has written since is never overwritten:
 * it is listed under «Problems».
 *
 * Run from the repository root (the catalogue must be seeded):
 *   PLAN101_ACCOUNTS='a@x.com:password,b@x.com:password' \
 *     node --experimental-strip-types infrastructure/scripts/plan-101-rule-atoms.mts [--apply]
 * `GATEWAY_URL` defaults to http://localhost.
 */
import { readFileSync } from 'node:fs';

const APPLY = process.argv.includes('--apply');
const BASE = `${process.env.GATEWAY_URL ?? 'http://localhost'}/api/v1`;
const GRAMMAR = 'grammar_rule_atom';

interface AtomDecision {
  key: string;
  title: string;
  description: string;
  track: 'grammar' | 'lexis';
  /** Catalogue key; absent on a LEXIS atom, which stays in the course (decision Р12). */
  catalog?: string;
}
interface TargetDecision {
  /** A piece of the exercise; absent — the whole exercise. */
  item?: string;
  /** Key of an atom of this rule, or a catalogue key where the rule does not teach the fact. */
  atom: string;
  role: 'focus' | 'context';
}
interface ExerciseDecision {
  /** One id per copy of the rule, in the order of `ruleIds`. */
  exerciseIds: string[];
  about: string;
  targets?: TargetDecision[];
  skip?: string;
}
interface RuleDecision {
  rule: string;
  ruleIds: string[];
  atoms: AtomDecision[];
  exercises: ExerciseDecision[];
}

interface Atom {
  id: string;
  key: string;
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

const DECISIONS = JSON.parse(
  readFileSync(
    new URL(
      '../../services/content-service/prisma/data/grammar-atoms/nb-rule-atoms.json',
      import.meta.url,
    ),
    'utf-8',
  ),
) as RuleDecision[];

const counts = { created: 0, linked: 0, addressed: 0, unchanged: 0, skipped: 0 };
const problems: string[] = [];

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

/** The rule's atoms by key, with the missing ones created and all of them linked. */
async function applyAtoms(session: Session, ruleId: string, decision: RuleDecision) {
  const living = await session.call<Atom[]>('GET', `/grammar-rules/${ruleId}/atoms`);
  if (!living) throw new Error(`${decision.rule}: the atoms are refused`);
  const idByKey = new Map(living.map((atom) => [atom.key, atom.id]));

  for (const atom of living) {
    if (!decision.atoms.some((a) => a.key === atom.key)) {
      problems.push(`${decision.rule}: atom «${atom.key}» is not in the decisions, left as is`);
    }
  }
  for (const { catalog, ...atom } of decision.atoms) {
    let linkedTo = living.find((a) => a.key === atom.key)?.catalogAtomId ?? null;
    if (!idByKey.has(atom.key)) {
      counts.created++;
      console.log(`  + atom «${atom.key}» (${atom.track})`);
      const created = APPLY
        ? await session.call<{ atomId: string }>('POST', `/grammar-rules/${ruleId}/atoms`, atom)
        : null;
      idByKey.set(atom.key, created?.atomId ?? `new:${atom.key}`);
      linkedTo = null;
    }
    if (catalog === undefined || linkedTo === catalog) continue;
    // Somebody chose another key: changing it is the author's decision, not the script's.
    if (linkedTo !== null) {
      problems.push(`${decision.rule}: «${atom.key}» is linked to ${linkedTo}, left as is`);
      continue;
    }
    counts.linked++;
    console.log(`  → «${atom.key}» = ${catalog}`);
    if (APPLY) {
      await session.call(
        'PUT',
        `/grammar-rules/${ruleId}/atoms/${idByKey.get(atom.key)}/catalog-link`,
        { catalogAtomId: catalog },
      );
    }
  }
  return idByKey;
}

async function applyTargets(
  session: Session,
  exerciseId: string,
  decision: ExerciseDecision,
  idByKey: Map<string, string>,
) {
  if (decision.targets === undefined) {
    counts.skipped++;
    return;
  }
  const name = `${exerciseId.slice(0, 8)} «${decision.about}»`;
  const current = await session.call<ExerciseTargets>('GET', `/exercises/${exerciseId}/targets`);
  if (!current) {
    problems.push(`${name}: the exercise is gone or refused`);
    return;
  }

  const wantedByItem = new Map<string | null, { atomId: string; role: string }[]>();
  for (const { item, atom, role } of decision.targets) {
    // A key with a colon is the catalogue's; the rest are atoms of this rule.
    const atomId = atom.includes(':') ? atom : idByKey.get(atom)!;
    wantedByItem.set(item ?? null, [...(wantedByItem.get(item ?? null) ?? []), { atomId, role }]);
  }

  for (const [itemKey, wanted] of wantedByItem) {
    const row = current.items.find((item) => item.itemKey === itemKey)?.targets ?? [];
    const grammar = row.filter((target) => target.atomType === GRAMMAR);
    const same =
      grammar.length === wanted.length &&
      wanted.every((w) => grammar.some((g) => g.atomId === w.atomId && g.role === w.role));
    if (same) {
      counts.unchanged++;
      continue;
    }
    if (grammar.length > 0) {
      problems.push(`${name} ${itemKey ?? ''}: addressed otherwise by the author, left as is`);
      continue;
    }
    // The write replaces the item's list, and refuses a list with a broken address in it.
    if (row.some((target) => target.broken !== null)) {
      problems.push(`${name} ${itemKey ?? ''}: a broken address on the item, not changed`);
      continue;
    }
    counts.addressed++;
    if (!APPLY) continue;
    await session.call('PUT', `/exercises/${exerciseId}/targets`, {
      itemKey,
      targets: [
        ...row.map(({ atomType, atomId, role }) => ({ atomType, atomId, role })),
        ...wanted.map((target) => ({ atomType: GRAMMAR, ...target })),
      ],
    });
  }
}

const accounts = (process.env.PLAN101_ACCOUNTS ?? '').split(',').filter(Boolean);
if (accounts.length === 0) throw new Error('PLAN101_ACCOUNTS=email:password[,email:password]');

console.log(APPLY ? 'Applying.' : 'Report only — nothing is written. Add --apply to write.');

const sessions: Session[] = [];
for (const account of accounts) {
  const colon = account.indexOf(':');
  sessions.push(await signIn(account.slice(0, colon), account.slice(colon + 1)));
}

for (const decision of DECISIONS) {
  for (const [copy, ruleId] of decision.ruleIds.entries()) {
    let owner: Session | undefined;
    for (const session of sessions) {
      const rule = await session.call<{ ownerUserId: string }>('GET', `/grammar-rules/${ruleId}`);
      if (rule?.ownerUserId === session.userId) owner = session;
    }
    if (!owner) {
      problems.push(`${decision.rule} (${ruleId}): no account given owns it`);
      continue;
    }
    console.log(`\n${decision.rule} (${owner.email})`);

    const pool = await owner.call<{ items: { exerciseId: string }[]; total: number }>(
      'GET',
      `/grammar-rules/${ruleId}/pool?limit=100`,
    );
    const decided = new Set(decision.exercises.map((exercise) => exercise.exerciseIds[copy]));
    for (const { exerciseId } of pool?.items ?? []) {
      if (!decided.has(exerciseId)) {
        problems.push(`${decision.rule}: exercise ${exerciseId} is not in the decisions`);
      }
    }

    // Atoms and links first: an answer given meanwhile is then already kept under the key.
    const idByKey = await applyAtoms(owner, ruleId, decision);
    for (const exercise of decision.exercises) {
      await applyTargets(owner, exercise.exerciseIds[copy], exercise, idByKey);
    }
  }
}

console.log(
  `\nAtoms created ${counts.created}, linked ${counts.linked}; items addressed ` +
    `${counts.addressed}, already so ${counts.unchanged}; exercises skipped ${counts.skipped}.`,
);
if (problems.length > 0) {
  console.log(`\nProblems:\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
}
