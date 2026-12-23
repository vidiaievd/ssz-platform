import { loadAtomAddresses } from './load-atom-addresses.js';

// Plan 101, step 11: where a written grammar atom id goes.

const OWN = 'a1000000-0000-5000-8000-000000000001';
const LINKED = 'a1000000-0000-5000-8000-000000000002';
const KEY = 'nb:passive.s-form';
const OLD_KEY = 'nb:passive.old';

function makePrisma(links: unknown[], replaced: unknown[]) {
  return {
    grammarRuleAtom: { findMany: jest.fn().mockResolvedValue(links) },
    grammarCatalogAtom: { findMany: jest.fn().mockResolvedValue(replaced) },
  };
}

describe('loadAtomAddresses', () => {
  it('leaves an atom without a link, reads retired atoms, and follows a replacement', async () => {
    const prisma = makePrisma(
      [{ id: LINKED, catalogAtomId: OLD_KEY }],
      [{ id: OLD_KEY, replacedById: KEY }],
    );

    const addresses = await loadAtomAddresses(prisma as never, [OWN, LINKED, OLD_KEY, KEY]);

    expect(addresses.of(OWN)).toStrictEqual({ atomId: OWN });
    expect(addresses.of(LINKED)).toStrictEqual({ atomId: KEY, courseAtomId: LINKED });
    expect(addresses.of(OLD_KEY)).toStrictEqual({ atomId: KEY });
    expect(addresses.of(KEY)).toStrictEqual({ atomId: KEY });
    // No `deletedAt` filter: an exercise may still address a retired atom.
    expect(prisma.grammarRuleAtom.findMany.mock.calls[0][0].where).toEqual({
      id: { in: [OWN, LINKED] },
      catalogAtomId: { not: null },
    });
  });

  it('reads nothing when there is nothing to look up', async () => {
    const prisma = makePrisma([], []);
    await loadAtomAddresses(prisma as never, []);
    expect(prisma.grammarRuleAtom.findMany).not.toHaveBeenCalled();
    expect(prisma.grammarCatalogAtom.findMany).not.toHaveBeenCalled();
  });
});
