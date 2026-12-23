import { NB_COURSE_ATOM_LINKS } from '../../prisma/data/grammar-atoms/nb-course-links.js';
import { NB_GRAMMAR_CATALOG } from '../../prisma/data/grammar-atoms/nb.js';
import type {
  GrammarCatalogAtomSeed,
  GrammarCatalogSeed,
} from '../../prisma/data/grammar-atoms/types.js';
import { planGrammarCatalog } from '../../prisma/grammar-catalog-plan.js';

// Plan 101, step 8: the seed refuses before it writes, and announces a replacement once.

const EMPTY = { topicIds: [], atoms: [] };

const text = { title: 'T', summary: 'S' };
const atom = (slug: string, replacedBy?: string): GrammarCatalogAtomSeed => ({
  slug,
  level: 'A1',
  texts: { en: text, nb: text, ru: text, uk: text },
  replacedBy,
});
const catalog = (...atoms: GrammarCatalogAtomSeed[]): GrammarCatalogSeed => ({
  language: 'nb',
  topics: [
    { slug: 'passive', category: 'VOICE', titles: { en: 'P', nb: 'P', ru: 'P', uk: 'P' }, atoms },
  ],
});
const stored = (...atoms: [string, string | null][]) => ({
  topicIds: ['nb:passive'],
  atoms: atoms.map(([id, replacedById]) => ({ id, replacedById })),
});

describe('planGrammarCatalog', () => {
  it('takes the Norwegian catalogue whole, and every course link names one of its atoms', () => {
    const plan = planGrammarCatalog([NB_GRAMMAR_CATALOG], EMPTY);
    expect(plan.topics).toHaveLength(23);
    expect(plan.atoms).toHaveLength(223);
    expect(plan.replacements).toEqual([]);

    const keys = new Set(plan.atoms.map((a) => a.id));
    expect(NB_COURSE_ATOM_LINKS.filter((l) => !keys.has(l.catalogKey))).toEqual([]);
  });

  it('fits every title into its column', () => {
    const plan = planGrammarCatalog([NB_GRAMMAR_CATALOG], EMPTY);
    const titles = [
      ...plan.topics.flatMap((t) => Object.values(t.titles)),
      ...plan.atoms.flatMap((a) => Object.values(a.texts).map((x) => x.title)),
    ];
    expect(titles.filter((t) => t.length > 160)).toEqual([]);
  });

  it('refuses a key that left the data', () => {
    expect(() =>
      planGrammarCatalog([catalog(atom('s-form'))], stored(['nb:passive.bli-form', null])),
    ).toThrow('nb:passive.bli-form: in the database, not in the data');
  });

  it('announces a replacement once', () => {
    const data = [catalog(atom('old', 'nb:passive.new'), atom('new'))];
    const before = stored(['nb:passive.old', null], ['nb:passive.new', null]);
    const after = stored(['nb:passive.old', 'nb:passive.new'], ['nb:passive.new', null]);

    expect(planGrammarCatalog(data, before).replacements).toEqual([
      { from: 'nb:passive.old', to: 'nb:passive.new' },
    ]);
    expect(planGrammarCatalog(data, after).replacements).toEqual([]);
  });

  it.each([
    ['an unknown successor', [atom('old', 'nb:passive.gone')], 'replaced by unknown'],
    [
      'a successor that is itself replaced',
      [atom('a', 'nb:passive.b'), atom('b', 'nb:passive.c'), atom('c')],
      'point at the live atom',
    ],
    ['itself', [atom('old', 'nb:passive.old')], 'point at the live atom'],
    ['a repeated key', [atom('s-form'), atom('s-form')], 'repeated key'],
    ['a malformed key', [atom('S_Form')], 'malformed key'],
  ])('refuses %s', (_name, atoms, message) => {
    expect(() => planGrammarCatalog([catalog(...atoms)], EMPTY)).toThrow(message);
  });

  it('refuses to take a replacement back', () => {
    expect(() =>
      planGrammarCatalog(
        [catalog(atom('old'), atom('new'))],
        stored(['nb:passive.old', 'nb:passive.new'], ['nb:passive.new', null]),
      ),
    ).toThrow('cannot be taken back');
  });
});
