import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  NB_COURSE_ATOM_LINKS,
  NB_COURSE_ATOM_SPLITS,
  NB_COURSE_ONLY_ATOMS,
} from '../../prisma/data/grammar-atoms/nb-course-links.js';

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

describe('norsk_it data and the table of catalogue links (plan 101, step 19)', () => {
  it('links exactly the atoms the table links, to the same keys', () => {
    const fromData = Object.values(atoms)
      .flat()
      .filter((atom) => atom.catalog !== undefined)
      .map((atom) => `${atom.key} ${atom.catalog}`);
    expect(fromData.sort()).toEqual(rows.map((row) => `${row.atom} ${row.catalogKey}`).sort());
  });

  it('leaves in the course the atoms the table leaves there', () => {
    const fromData = Object.values(atoms)
      .flat()
      .filter((atom) => atom.catalog === undefined)
      .map((atom) => atom.key);
    const expected = NB_COURSE_ONLY_ATOMS.filter((row) => row.course === 'norsk_it').map(
      (row) => row.atom,
    );
    expect(fromData.sort()).toEqual(expected.sort());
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
      for (const key of split.exercises.drop) {
        expect(targets.get(key)).not.toContain(split.atom);
        expect(targets.get(key)).not.toContain(split.from);
      }
    }
  });
});
