jest.mock('../../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { GetRulePoolHandler } from './get-rule-pool.handler.js';
import { GetRulePoolQuery } from './get-rule-pool.query.js';

const RULE = '00000000-0000-4000-8000-000000000001';
const LINKED = '00000000-0000-4000-8000-00000000000a';
const SAME_FACT = '00000000-0000-4000-8000-00000000000b';
const UNLINKED = '00000000-0000-4000-8000-00000000000c';

function setup(input: {
  pool?: string[];
  atoms?: string[];
  targets?: string[];
  links?: Record<string, string>;
  replaced?: Record<string, string>;
}) {
  const links = input.links ?? {};
  const prisma = {
    grammarRuleExercisePool: {
      findMany: async () => (input.pool ?? []).map((exerciseId) => ({ exerciseId })),
    },
    // Two readers: the rule's own atoms, and the links of whatever ids were written.
    grammarRuleAtom: {
      findMany: async ({ where }: { where: { grammarRuleId?: string; id?: { in: string[] } } }) =>
        where.grammarRuleId
          ? (input.atoms ?? []).map((id) => ({ id }))
          : where
              .id!.in.filter((id) => links[id])
              .map((id) => ({ id, catalogAtomId: links[id] })),
    },
    exerciseItemTarget: {
      findMany: async () => (input.targets ?? []).map((atomId) => ({ atomId })),
    },
    grammarCatalogAtom: {
      findMany: async () =>
        Object.entries(input.replaced ?? {}).map(([id, replacedById]) => ({ id, replacedById })),
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new GetRulePoolHandler(prisma as any).execute(new GetRulePoolQuery(RULE));
}

describe('GetRulePoolHandler', () => {
  it('answers the exercises alone for a rule without atoms', async () => {
    expect(await setup({ pool: ['e1'] })).toEqual({ exerciseIds: ['e1'], atoms: [] });
  });

  it('gives atoms under the ids their cards have, and says which the pool asks about', async () => {
    const result = await setup({
      pool: ['e1'],
      atoms: [LINKED, UNLINKED],
      // Another course's atom of the same fact, named by an exercise of this pool.
      targets: [SAME_FACT],
      links: { [LINKED]: 'nb:passive.s-form', [SAME_FACT]: 'nb:passive.s-form' },
    });
    expect(result.atoms).toEqual([
      { atomId: 'nb:passive.s-form', inPool: true },
      { atomId: UNLINKED, inPool: false },
    ]);
  });

  it('counts two atoms of one fact once, a retired key as its successor', async () => {
    const result = await setup({
      pool: ['e1'],
      atoms: [LINKED, SAME_FACT],
      targets: ['nb:passive.new'],
      links: { [LINKED]: 'nb:passive.old', [SAME_FACT]: 'nb:passive.new' },
      replaced: { 'nb:passive.old': 'nb:passive.new' },
    });
    expect(result.atoms).toEqual([{ atomId: 'nb:passive.new', inPool: true }]);
  });
});
