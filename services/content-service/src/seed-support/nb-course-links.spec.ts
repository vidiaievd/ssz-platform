import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  NB_COURSE_ATOM_LINKS,
  NB_COURSE_ATOM_SPLITS,
  NB_COURSE_ONLY_ATOMS,
} from '../../prisma/data/grammar-atoms/nb-course-links.js';
import { NB_GRAMMAR_CATALOG } from '../../prisma/data/grammar-atoms/nb.js';
import { planGrammarCatalog } from '../../prisma/grammar-catalog-plan.js';

interface Atom {
  key: string;
  catalog?: string;
}

const DATA = join(__dirname, '../../prisma/data/norsk-it');
const atoms = JSON.parse(readFileSync(join(DATA, 'grammar-atoms.json'), 'utf-8')) as Record<
  string,
  Atom[]
>;
const exercises = JSON.parse(readFileSync(join(DATA, 'exercises.json'), 'utf-8')) as Record<
  string,
  { key: string; targets?: { atom: string }[] }[]
>;

const rows = [...NB_COURSE_ATOM_LINKS, ...NB_COURSE_ATOM_SPLITS].filter(
  (row) => row.course === 'norsk_it',
);

const inData = Object.values(atoms).flat();
const catalogKeys = new Set(
  planGrammarCatalog([NB_GRAMMAR_CATALOG], { topicIds: [], atoms: [] })
    .atoms.filter((atom) => !atom.replacedById)
    .map((atom) => atom.id),
);

// The table is the record of the links made to the courses as they were (leksjon 1–3). Units
// written later name the catalogue atom in the data itself, so the table is a subset of it.
describe('norsk_it data and the table of catalogue links (plan 101, step 19)', () => {
  it('holds every link of the table, to the same key', () => {
    const fromData = inData.map((atom) => `${atom.key} ${atom.catalog}`);
    expect(fromData).toEqual(
      expect.arrayContaining(rows.map((row) => `${row.atom} ${row.catalogKey}`)),
    );
  });

  it('links only to live atoms of the catalogue, each catalogue atom once', () => {
    const linked = inData.flatMap((atom) => atom.catalog ?? []);
    expect(linked.filter((key) => !catalogKeys.has(key))).toEqual([]);
    expect(linked.filter((key, i) => linked.indexOf(key) !== i)).toEqual([]);
  });

  it('leaves in the course the atoms the table leaves there', () => {
    const own = inData.filter((atom) => atom.catalog === undefined).map((atom) => atom.key);
    const expected = NB_COURSE_ONLY_ATOMS.filter((row) => row.course === 'norsk_it').map(
      (row) => row.atom,
    );
    expect(own).toEqual(expect.arrayContaining(expected));
  });

  it('addresses every split exercise as the split says', () => {
    const targets = new Map(
      Object.values(exercises)
        .flat()
        .map((ex) => [ex.key, (ex.targets ?? []).map((t) => t.atom.split(':')[1])]),
    );
    for (const split of NB_COURSE_ATOM_SPLITS.filter((s) => s.course === 'norsk_it')) {
      for (const key of split.exercises.move) {
        expect(targets.get(key)).toContain(split.atom);
        expect(targets.get(key)).not.toContain(split.from);
      }
      for (const key of split.exercises.add) {
        expect(targets.get(key)).toEqual(expect.arrayContaining([split.atom, split.from]));
      }
      // The table is a record: an exercise it names may have left the course since (plan 102).
      for (const key of split.exercises.drop.filter((k) => targets.has(k))) {
        expect(targets.get(key)).not.toContain(split.atom);
        expect(targets.get(key)).not.toContain(split.from);
      }
    }
  });
});
