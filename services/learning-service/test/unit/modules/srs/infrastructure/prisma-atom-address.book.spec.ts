import type { GrammarAtomAddressChange } from '@ssz/contracts';
import { PrismaAtomAddressBook } from '../../../../../src/modules/srs/infrastructure/persistence/prisma-atom-address.book.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const K1 = 'nb:passive.s-form';
const K2 = 'nb:passive.bli-form';
const at = (day: number) => new Date(Date.UTC(2026, 11, day));

type Row = Record<string, any>;

const card = (id: string, userId: string, contentId: string, over: Row = {}): Row => ({
  id,
  userId,
  contentType: 'GRAMMAR_ATOM',
  contentId,
  track: 'GRAMMAR',
  state: 'REVIEW',
  reps: 1,
  lastReviewedAt: at(1),
  createdAt: at(1),
  stateBeforePause: null,
  mergedInto: null,
  ...over,
});

const matches = (row: Row, where: Row): boolean =>
  Object.entries(where).every(([key, want]) =>
    want !== null && typeof want === 'object' && 'in' in want
      ? want.in.includes(row[key])
      : row[key] === want,
  );

/** The tables in memory, with the unique key of the cards checked on every write. */
function setup(cards: Row[]) {
  const aliases: Row[] = [];
  const processed: Row[] = [];
  const sql: string[] = [];

  const write = (row: Row, data: Row) => {
    Object.assign(row, data);
    const keys = cards.map((c) => `${c.userId}|${c.contentType}|${c.contentId}`);
    if (new Set(keys).size !== keys.length) throw new Error('unique violation');
  };
  const table = (rows: Row[], id: string, onWrite: (row: Row, data: Row) => void = Object.assign) => ({
    findUnique: async ({ where }: Row) => rows.find((r) => r[id] === where[id]) ?? null,
    findMany: async ({ where }: Row) => rows.filter((r) => matches(r, where)).map((r) => ({ ...r })),
    create: async ({ data }: Row) => void rows.push({ ...data }),
    update: async ({ where, data }: Row) => onWrite(rows.find((r) => r[id] === where[id])!, data),
    updateMany: async ({ where, data }: Row) => {
      const hit = rows.filter((r) => matches(r, where));
      for (const row of hit) onWrite(row, data);
      return { count: hit.length };
    },
    upsert: async ({ where, create, update }: Row) => {
      const row = rows.find((r) => r[id] === where[id]);
      if (row) Object.assign(row, update);
      else rows.push({ ...create });
    },
  });

  const tx = {
    srsReviewCard: table(cards, 'id', write),
    atomAlias: table(aliases, 'fromId'),
    processedEvent: table(processed, 'eventId'),
    atomFlag: table([], 'id'),
    $executeRaw: async (strings: TemplateStringsArray) => {
      sql.push(strings.join('?'));
      return 0;
    },
  };
  const prisma = { ...tx, $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) };
  const book = new PrismaAtomAddressBook(prisma as never);
  let events = 0;
  const apply = (change: GrammarAtomAddressChange, eventId = `e${++events}`) =>
    book.apply({ eventId, eventType: 'content.grammar_atom.address_changed' }, change);
  const alias = async (id: string) => (await book.aliasesOf([id])).get(id);
  const of = (id: string) => cards.find((c) => c.id === id)!;
  return { apply, alias, of, sql };
}

const change = (
  from: string,
  to: string | null,
  reason: GrammarAtomAddressChange['reason'],
  day: number,
): GrammarAtomAddressChange => ({ from, to, reason, changedAt: at(day) });

describe('PrismaAtomAddressBook (plan 101, steps 14–15)', () => {
  it('moves every learner’s card with its schedule, onto the grammar track', async () => {
    const { apply, alias, of } = setup([
      card('c1', 'u1', A, { reps: 7, track: 'LEXIS' }),
      card('c2', 'u2', A, { state: 'SUSPENDED' }),
      card('other', 'u1', B),
    ]);

    expect(await apply(change(A, K1, 'linked', 10))).toEqual({ moved: 2, merged: 0, restored: 0 });
    expect(of('c1')).toMatchObject({ contentId: K1, reps: 7, track: 'GRAMMAR', state: 'REVIEW' });
    expect(of('c2')).toMatchObject({ contentId: K1, state: 'SUSPENDED', mergedInto: null });
    expect(of('other').contentId).toBe(B);
    expect(await alias(A)).toBe(K1);
  });

  it('does nothing on a repeated event', async () => {
    const { apply, of } = setup([card('c1', 'u1', A)]);
    await apply(change(A, K1, 'linked', 10), 'same');
    of('c1').contentId = A;
    expect(await apply(change(A, K1, 'linked', 10), 'same')).toBeNull();
    expect(of('c1').contentId).toBe(A);
  });

  it('hides the weaker card under the old id', async () => {
    const { apply, of } = setup([
      card('old', 'u1', A, { reps: 1, state: 'LEARNING' }),
      card('new', 'u1', K1, { reps: 5 }),
    ]);

    expect(await apply(change(A, K1, 'linked', 10))).toEqual({ moved: 0, merged: 1, restored: 0 });
    expect(of('new')).toMatchObject({ contentId: K1, state: 'REVIEW', mergedInto: null });
    expect(of('old')).toMatchObject({
      contentId: A,
      state: 'SUSPENDED',
      stateBeforePause: 'LEARNING',
      mergedInto: 'new',
    });
  });

  it('gives the card that stays the later dates of the two (plan 105)', async () => {
    const { apply, of } = setup([
      card('u1-old', 'u1', A, { reps: 1, lastRecalledAt: at(5) }),
      card('u1-new', 'u1', K1, { reps: 5, lastRecalledAt: null }),
      card('u2-old', 'u2', A, { reps: 9, lastRecalledAt: at(6), lastRecallMissedAt: null }),
      card('u2-new', 'u2', K1, { reps: 2, lastRecalledAt: at(3), lastRecallMissedAt: at(7) }),
    ]);

    await apply(change(A, K1, 'linked', 10));
    expect(of('u1-new')).toMatchObject({ contentId: K1, lastRecalledAt: at(5) });
    expect(of('u2-old')).toMatchObject({
      contentId: K1,
      lastRecalledAt: at(6),
      lastRecallMissedAt: at(7),
    });
  });

  it('swaps the ids when the card on the key loses', async () => {
    const { apply, of } = setup([
      card('old', 'u1', A, { reps: 9 }),
      card('new', 'u1', K1, { reps: 2 }),
    ]);

    await apply(change(A, K1, 'linked', 10));
    expect(of('old')).toMatchObject({ contentId: K1, state: 'REVIEW', reps: 9 });
    expect(of('new')).toMatchObject({ contentId: A, state: 'SUSPENDED', mergedInto: 'old' });
  });

  it('keeps the card that takes ratings over a suspended one, on the key or not', async () => {
    const { apply, of } = setup([
      card('u1-old', 'u1', A, { reps: 1 }),
      card('u1-new', 'u1', K1, { reps: 30, state: 'SUSPENDED' }),
      card('u2-old', 'u2', A, { reps: 30, state: 'SUSPENDED' }),
      card('u2-new', 'u2', K1, { reps: 1 }),
    ]);

    await apply(change(A, K1, 'linked', 10));
    expect(of('u1-old')).toMatchObject({ contentId: K1, state: 'REVIEW' });
    expect(of('u1-new')).toMatchObject({ contentId: A, stateBeforePause: 'SUSPENDED' });
    expect(of('u2-new')).toMatchObject({ contentId: K1, state: 'REVIEW' });
    expect(of('u2-old')).toMatchObject({ contentId: A, stateBeforePause: 'SUSPENDED' });
  });

  it('leaves the cards on a relink and an unlink, and brings back what a merge hid', async () => {
    const { apply, alias, of, sql } = setup([card('c1', 'u1', A)]);
    await apply(change(A, K1, 'linked', 10));
    await apply(change(A, K2, 'relinked', 11));
    expect(of('c1').contentId).toBe(K1);
    expect(await alias(A)).toBe(K2);

    await apply(change(A, null, 'unlinked', 12));
    expect(of('c1').contentId).toBe(K1);
    expect(await alias(A)).toBeNull();
    expect(sql.at(-1)).toMatch(/SET state = COALESCE\(state_before_pause/);
    expect(sql.at(-1)).toMatch(/merged_into IS NOT NULL/);
  });

  it('a replaced key takes its cards and every alias to the successor', async () => {
    const { apply, alias, of } = setup([card('c1', 'u1', A)]);
    await apply(change(A, K1, 'linked', 10));
    expect(await apply(change(K1, K2, 'replaced', 11))).toMatchObject({ moved: 1 });
    expect(of('c1').contentId).toBe(K2);
    expect(await alias(A)).toBe(K2);
    expect(await alias(K1)).toBe(K2);
  });

  describe('events out of order', () => {
    it('a link after the relink that overtook it moves the memory, not the alias', async () => {
      const { apply, alias, of } = setup([card('c1', 'u1', A)]);
      await apply(change(A, K2, 'relinked', 11));
      expect(of('c1').contentId).toBe(A);
      await apply(change(A, K1, 'linked', 10));
      expect(of('c1').contentId).toBe(K1);
      expect(await alias(A)).toBe(K2);
    });

    it('a link after its unlink leaves the course atom to itself', async () => {
      const { apply, alias, of } = setup([card('c1', 'u1', A)]);
      await apply(change(A, null, 'unlinked', 11));
      await apply(change(A, K1, 'linked', 10));
      expect(of('c1').contentId).toBe(A);
      expect(await alias(A)).toBeNull();
    });

    it('a link to a key replaced meanwhile goes to the successor', async () => {
      const { apply, alias, of } = setup([card('c1', 'u1', A)]);
      await apply(change(K1, K2, 'replaced', 11));
      await apply(change(A, K1, 'linked', 10));
      expect(of('c1').contentId).toBe(K2);
      expect(await alias(A)).toBe(K2);
    });
  });
});
