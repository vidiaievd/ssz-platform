import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NB_GRAMMAR_CATALOG } from '../../prisma/data/grammar-atoms/nb.js';
import { grammarCatalogKey } from '../../prisma/data/grammar-atoms/types.js';

interface Rule {
  rule: string;
  ruleIds: string[];
  atoms: { key: string; track: string; catalog?: string }[];
  exercises: {
    exerciseIds: string[];
    about: string;
    targets?: { item?: string; atom: string; role: string }[];
    skip?: string;
  }[];
}

const rules = JSON.parse(
  readFileSync(join(__dirname, '../../prisma/data/grammar-atoms/nb-rule-atoms.json'), 'utf-8'),
) as Rule[];

const living = new Set(
  NB_GRAMMAR_CATALOG.topics.flatMap((topic) =>
    topic.atoms
      .filter((atom) => atom.replacedBy === undefined)
      .map((atom) => grammarCatalogKey(NB_GRAMMAR_CATALOG.language, topic.slug, atom.slug)),
  ),
);

describe('atoms of the rules that had none (plan 101, G9)', () => {
  it('links every GRAMMAR atom to a living catalogue key, and no LEXIS atom', () => {
    for (const { rule, atoms } of rules) {
      for (const atom of atoms) {
        const where = `${rule}: ${atom.key}`;
        expect([where, atom.catalog !== undefined]).toEqual([where, atom.track === 'grammar']);
        if (atom.catalog !== undefined) expect(living).toContain(atom.catalog);
      }
      // One fact twice in one rule would split what the learner knows about it for the author.
      const keys = atoms.flatMap((atom) => [atom.key, atom.catalog ?? []].flat());
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('decides every exercise once, for every copy of the rule', () => {
    const ids = rules.flatMap(({ exercises }) => exercises.flatMap((ex) => ex.exerciseIds));
    expect(new Set(ids).size).toBe(ids.length);
    for (const { ruleIds, exercises } of rules) {
      for (const exercise of exercises) {
        expect(exercise.exerciseIds).toHaveLength(ruleIds.length);
        // Addressed or skipped with a reason, never both and never neither.
        expect(exercise.targets === undefined).toBe((exercise.skip ?? '') !== '');
      }
    }
  });

  it('addresses only atoms of the same rule or living catalogue keys, one fact once', () => {
    for (const { rule, atoms, exercises } of rules) {
      const catalogOf = new Map(atoms.map((atom) => [atom.key, atom.catalog ?? atom.key]));
      for (const { about, targets = [] } of exercises) {
        const facts = targets.map(({ item, atom, role }) => {
          expect(['focus', 'context']).toContain(role);
          const where = `${rule}: ${about}: ${atom}`;
          expect([where, catalogOf.has(atom) || living.has(atom)]).toEqual([where, true]);
          return `${item ?? ''} ${catalogOf.get(atom) ?? atom}`;
        });
        expect(new Set(facts).size).toBe(facts.length);
      }
    }
  });
});
