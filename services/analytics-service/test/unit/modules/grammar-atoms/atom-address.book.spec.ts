import { jest } from '@jest/globals';
import type { GrammarAtomAddressChange } from '@ssz/contracts';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { AtomAddressBook } =
  await import('../../../../src/modules/grammar-atoms/atom-address.book.js');

const A = '11111111-1111-4111-8111-111111111111';
const K1 = 'nb:passive.s-form';
const K2 = 'nb:passive.bli-form';

function setup({ seen = false, aliases = {} as Record<string, unknown> } = {}) {
  const tx = {
    $executeRaw: jest.fn(async (_sql: TemplateStringsArray, ..._values: unknown[]) => 0),
    processedEvent: { createMany: jest.fn(async () => ({ count: seen ? 0 : 1 })) },
    atomAlias: {
      findUnique: jest.fn(async ({ where }: any) => aliases[where.fromId] ?? null),
      upsert: jest.fn(async (_args: any) => undefined),
      updateMany: jest.fn(async (_args: any) => ({ count: 0 })),
    },
    atomEvidence: { updateMany: jest.fn(async (_args: any) => ({ count: 3 })) },
    weakRuleDaily: { updateMany: jest.fn(async (_args: any) => ({ count: 1 })) },
  };
  const book = new (AtomAddressBook as any)({
    $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  });
  const apply = (from: string, to: string | null, reason: GrammarAtomAddressChange['reason']) =>
    book.apply(
      { eventId: 'e1', eventType: 't' },
      { from, to, reason, changedAt: new Date('2026-12-22T10:00:00Z') },
    );
  return { tx, apply };
}

describe('AtomAddressBook (plan 101, step 16)', () => {
  it('moves evidence and weak rules, the old id into course_atom_id', async () => {
    const { tx, apply } = setup();
    expect(await apply(A, K1, 'linked')).toEqual({ evidence: 3, weakRules: 1 });
    expect(tx.atomEvidence.updateMany).toHaveBeenCalledWith({
      where: { atomType: 'grammar_rule_atom', atomId: A },
      data: { atomId: K1, courseAtomId: A },
    });
    expect(tx.weakRuleDaily.updateMany).toHaveBeenCalledWith({
      where: { atomType: 'grammar_rule_atom', atomId: A },
      data: { atomId: K1 },
    });
    expect(tx.atomAlias.updateMany).not.toHaveBeenCalled();
  });

  it('a replaced key keeps the course atom that is there and takes its aliases along', async () => {
    const { tx, apply } = setup();
    await apply(K1, K2, 'replaced');
    expect(tx.atomEvidence.updateMany).toHaveBeenCalledWith({
      where: { atomType: 'grammar_rule_atom', atomId: K1 },
      data: { atomId: K2 },
    });
    expect(tx.atomAlias.updateMany).toHaveBeenCalledWith({
      where: { toId: K1 },
      data: { toId: K2 },
    });
  });

  it.each([
    ['relinked', K2],
    ['unlinked', null],
  ] as const)('%s changes the alias and leaves the rows', async (reason, to) => {
    const { tx, apply } = setup();
    expect(await apply(A, to, reason)).toEqual({ evidence: 0, weakRules: 0 });
    expect(tx.atomAlias.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ toId: to }) }),
    );
    expect(tx.atomEvidence.updateMany).not.toHaveBeenCalled();
  });

  it('does nothing on a repeated event', async () => {
    const { tx, apply } = setup({ seen: true });
    expect(await apply(A, K1, 'linked')).toBeNull();
    expect(tx.atomAlias.upsert).not.toHaveBeenCalled();
    expect(tx.atomEvidence.updateMany).not.toHaveBeenCalled();
  });
});
