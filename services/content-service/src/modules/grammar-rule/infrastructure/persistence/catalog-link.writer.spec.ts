import { writeCatalogLink } from './catalog-link.writer.js';
import { GrammarRuleDomainError } from '../../domain/exceptions/grammar-rule-domain.exceptions.js';

// Plan 101, step 10: the link and its event are one write.

const ATOM = 'a1000000-0000-5000-8000-000000000001';
const KEY = 'nb:passive.s-form';

function makeTx(
  atom: Record<string, unknown> | null,
  catalog: Record<string, { id: string; replacedById: string | null }> = {
    [KEY]: { id: KEY, replacedById: null },
  },
) {
  const calls: string[] = [];
  const tx = {
    $queryRaw: jest.fn((sql: TemplateStringsArray) => {
      calls.push(sql.join('?').includes('FOR UPDATE') ? 'lock atom' : 'lock catalogue');
      return Promise.resolve([]);
    }),
    grammarRuleAtom: {
      findUnique: jest.fn(() => {
        calls.push('read atom');
        return Promise.resolve(atom);
      }),
      update: jest.fn(() => {
        calls.push('write');
        return Promise.resolve({});
      }),
    },
    grammarCatalogAtom: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) => {
        calls.push('read catalogue');
        return Promise.resolve(catalog[where.id] ?? null);
      }),
    },
    outbox: {
      create: jest.fn<Promise<unknown>, [{ data: { payload: string; routingKey: string } }]>(() => {
        calls.push('event');
        return Promise.resolve({});
      }),
    },
  };
  return { tx, calls };
}

const row = (over: Record<string, unknown> = {}) => ({
  grammarRuleId: 'rule-1',
  track: 'GRAMMAR',
  deletedAt: null,
  grammarRule: { targetLanguage: 'nb', deletedAt: null },
  catalogAtom: null,
  ...over,
});

const link = (tx: unknown, catalogAtomId: string | null = KEY, ruleId?: string) =>
  writeCatalogLink(tx as never, { courseAtomId: ATOM, catalogAtomId, ruleId });

describe('writeCatalogLink', () => {
  it('locks before it reads, then writes the link and the event', async () => {
    const { tx, calls } = makeTx(row());

    expect((await link(tx)).isOk).toBe(true);

    expect(calls).toEqual([
      'lock atom',
      'read atom',
      'lock catalogue',
      'read catalogue',
      'write',
      'event',
    ]);
    expect(tx.grammarRuleAtom.update).toHaveBeenCalledWith({
      where: { id: ATOM },
      data: { catalogAtomId: KEY },
    });
    const { data } = tx.outbox.create.mock.calls[0][0];
    expect(data.routingKey).toBe('content.grammar_atom.address_changed');
    expect(JSON.parse(data.payload)).toMatchObject({
      eventType: 'content.grammar_atom.address_changed',
      payload: { from: ATOM, to: KEY, reason: 'linked', changedAt: expect.any(String) },
    });
  });

  it('announces a link taken off with no address', async () => {
    const { tx } = makeTx(row({ catalogAtom: { id: KEY, replacedById: null } }));
    await link(tx, null);
    expect(JSON.parse(tx.outbox.create.mock.calls[0][0].data.payload).payload).toMatchObject({
      from: ATOM,
      to: null,
      reason: 'unlinked',
    });
  });

  it('writes nothing for a link already there', async () => {
    const { tx, calls } = makeTx(row({ catalogAtom: { id: KEY, replacedById: null } }));
    expect((await link(tx)).isOk).toBe(true);
    expect(calls).not.toContain('write');
    expect(calls).not.toContain('event');
  });

  it.each([
    ['a missing atom', null],
    ['a retired atom', row({ deletedAt: new Date() })],
    [
      'an atom of a retired rule',
      row({ grammarRule: { targetLanguage: 'nb', deletedAt: new Date() } }),
    ],
    ['an atom of another rule', row({ grammarRuleId: 'rule-2' })],
  ])('does not find %s', async (_name, atom) => {
    const { tx, calls } = makeTx(atom);
    expect((await link(tx, KEY, 'rule-1')).error).toBe(GrammarRuleDomainError.ATOM_NOT_FOUND);
    expect(calls).not.toContain('write');
  });

  it('refuses a key the catalogue does not have', async () => {
    const { tx, calls } = makeTx(row(), {});
    expect((await link(tx)).error).toBe(GrammarRuleDomainError.CATALOG_ATOM_NOT_FOUND);
    expect(calls).not.toContain('write');
  });
});
