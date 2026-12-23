// Course atom → catalogue atom, for the Norwegian courses on the platform (plan 101, step 2).
// Read by the linking script and the seeds of session G6; nothing applies it before then.
//
// A course atom is found by (rule title, atom key), not by uuid: `norsk_it` is seeded twice
// on dev, and both copies must get the same links.

export interface CourseAtomLink {
  course: 'norsk_it' | 'norsk_b1';
  /** `grammar_rules.title`. */
  rule: string;
  /** `grammar_rule_atoms.key` inside that rule. */
  atom: string;
  catalogKey: string;
}

const REGISTER = 'Formelt og uformelt register. Høflige uttrykk';
const PERFECT = 'Perfektum: erfaring og resultat så langt';
const PASSIVE_IT = 'Passiv i prosess- og prosjektspråk';
const NOUNS = 'Substantiv: bestemthet og eiendom';
const ADJECTIVES = 'Adjektiv';
const PAST = 'Preteritum, perfektum, pluskvamperfektum';
const PASSIVE = 'Passiv';
const RELATIVE = 'Relativsetninger';

/** The GRAMMAR atoms the courses have today: 29 rows, 39 atoms on dev. */
export const NB_COURSE_ATOM_LINKS: readonly CourseAtomLink[] = [
  { course: 'norsk_it', rule: REGISTER, atom: 'polite-modal', catalogKey: 'nb:modal.polite' },
  { course: 'norsk_it', rule: REGISTER, atom: 'lurte-pa-om', catalogKey: 'nb:reported.at-om-hv' },
  {
    course: 'norsk_it',
    rule: REGISTER,
    atom: 'indirect-question-order',
    catalogKey: 'nb:word-order.indirect-question',
  },
  {
    course: 'norsk_it',
    rule: PERFECT,
    atom: 'perfect-vs-preterite',
    catalogKey: 'nb:tense.perfect-or-preterite',
  },
  { course: 'norsk_it', rule: PERFECT, atom: 'perfect-form', catalogKey: 'nb:tense.perfect-form' },
  {
    course: 'norsk_it',
    rule: PERFECT,
    atom: 'perfect-word-order',
    catalogKey: 'nb:word-order.main-adverb',
  },
  { course: 'norsk_it', rule: PASSIVE_IT, atom: 's-passive', catalogKey: 'nb:passive.s-form' },
  { course: 'norsk_it', rule: PASSIVE_IT, atom: 'bli-passive', catalogKey: 'nb:passive.bli-form' },
  {
    course: 'norsk_it',
    rule: PASSIVE_IT,
    atom: 'modal-s-passive',
    catalogKey: 'nb:passive.modal-s-form',
  },
  {
    course: 'norsk_it',
    rule: PASSIVE_IT,
    atom: 'passive-agent-av',
    catalogKey: 'nb:passive.agent-av',
  },

  {
    course: 'norsk_b1',
    rule: NOUNS,
    atom: 'definite-singular',
    catalogKey: 'nb:noun.definite-singular',
  },
  {
    course: 'norsk_b1',
    rule: NOUNS,
    atom: 'indefinite-plural',
    catalogKey: 'nb:noun.indefinite-plural',
  },
  {
    course: 'norsk_b1',
    rule: NOUNS,
    atom: 'definite-plural',
    catalogKey: 'nb:noun.definite-plural',
  },
  {
    course: 'norsk_b1',
    rule: NOUNS,
    atom: 'double-definiteness',
    catalogKey: 'nb:noun.double-definiteness',
  },
  {
    course: 'norsk_b1',
    rule: NOUNS,
    atom: 'possessive',
    catalogKey: 'nb:possessive.reflexive-sin',
  },
  {
    course: 'norsk_b1',
    rule: ADJECTIVES,
    atom: 'indefinite-agreement',
    catalogKey: 'nb:adjective.indefinite-agreement',
  },
  {
    course: 'norsk_b1',
    rule: ADJECTIVES,
    atom: 'definite-form',
    catalogKey: 'nb:adjective.definite-form',
  },
  {
    course: 'norsk_b1',
    rule: ADJECTIVES,
    atom: 'comparison',
    catalogKey: 'nb:adjective.comparison',
  },
  { course: 'norsk_b1', rule: PAST, atom: 'weak-preterite', catalogKey: 'nb:tense.preterite-weak' },
  {
    course: 'norsk_b1',
    rule: PAST,
    atom: 'perfect-formation',
    catalogKey: 'nb:tense.perfect-form',
  },
  {
    course: 'norsk_b1',
    rule: PAST,
    atom: 'pluperfect-formation',
    catalogKey: 'nb:tense.pluperfect',
  },
  {
    course: 'norsk_b1',
    rule: PAST,
    atom: 'tense-choice',
    catalogKey: 'nb:tense.perfect-or-preterite',
  },
  { course: 'norsk_b1', rule: PASSIVE, atom: 's-passive', catalogKey: 'nb:passive.s-form' },
  { course: 'norsk_b1', rule: PASSIVE, atom: 'bli-passive', catalogKey: 'nb:passive.bli-form' },
  { course: 'norsk_b1', rule: PASSIVE, atom: 'passive-choice', catalogKey: 'nb:passive.s-or-bli' },
  { course: 'norsk_b1', rule: PASSIVE, atom: 'agent-phrase', catalogKey: 'nb:passive.agent-av' },
  { course: 'norsk_b1', rule: RELATIVE, atom: 'som-subject-object', catalogKey: 'nb:relative.som' },
  {
    course: 'norsk_b1',
    rule: RELATIVE,
    atom: 'preposition-placement',
    catalogKey: 'nb:relative.preposition',
  },
  { course: 'norsk_b1', rule: RELATIVE, atom: 'der-hvor', catalogKey: 'nb:relative.der-hvor' },
];

/** LEXIS atoms: learnt word by word, they stay in the course without a link (decision Р12). */
export const NB_COURSE_ONLY_ATOMS: readonly Omit<CourseAtomLink, 'catalogKey'>[] = [
  { course: 'norsk_it', rule: REGISTER, atom: 'softening-phrases' },
  { course: 'norsk_b1', rule: NOUNS, atom: 'gender' },
  { course: 'norsk_b1', rule: NOUNS, atom: 'irregular-plural' },
  { course: 'norsk_b1', rule: ADJECTIVES, atom: 'irregular-adjective' },
  { course: 'norsk_b1', rule: ADJECTIVES, atom: 'irregular-comparison' },
  { course: 'norsk_b1', rule: PAST, atom: 'strong-preterite' },
];

/**
 * A course atom that covered two facts. It narrows to the one linked above and keeps its
 * history (decision Р9); the other fact becomes a new atom of the same rule, starting from
 * nothing. `exercises` names every exercise whose address changes, by what it really asks:
 * `move` — only the new atom, `add` — both, `drop` — the old atom is taken off, none given.
 */
export interface CourseAtomSplit extends CourseAtomLink {
  /** The atom that narrows. */
  from: string;
  /** What the author sees. The other texts come from the catalogue. */
  title: string;
  /** A new note for the atom that narrows, where the old one claimed both facts. */
  narrowedNote?: string;
  exercises: { move: readonly string[]; add: readonly string[]; drop: readonly string[] };
}

// `norsk_it` exercises are keys of norsk-it/exercises.json; `norsk_b1` ones are exercise ids.
export const NB_COURSE_ATOM_SPLITS: readonly CourseAtomSplit[] = [
  {
    course: 'norsk_it',
    rule: REGISTER,
    from: 'polite-modal',
    atom: 'modal-infinitive',
    title: 'Modalverb + infinitiv uten «å»',
    catalogKey: 'nb:modal.bare-infinitive',
    // The gaps ask vise / å vise / viser: the infinitive, never the polite form.
    exercises: { move: ['it-g1-mc', 'it-g2-rep', 'it-g3-rep', 'it-g1-err'], add: [], drop: [] },
  },
  {
    course: 'norsk_it',
    rule: REGISTER,
    from: 'indirect-question-order',
    atom: 'subordinate-adverb',
    title: '«ikke» foran verbet i leddsetning',
    catalogKey: 'nb:word-order.subordinate-adverb',
    exercises: {
      move: ['it-g2-rep'],
      add: ['it-g1-mc', 'it-g1-ss', 'it-g1-err'],
      // Three choices of tone; the order of words is right in every option.
      drop: ['it-g1-mc2'],
    },
  },
  {
    course: 'norsk_it',
    rule: PERFECT,
    from: 'perfect-word-order',
    atom: 'inversion',
    title: 'Inversjon etter «Så langt»',
    catalogKey: 'nb:word-order.inversion',
    exercises: { move: ['it-g3-rep'], add: [], drop: [] },
  },
  {
    course: 'norsk_b1',
    rule: NOUNS,
    from: 'possessive',
    atom: 'genitive',
    title: 'Genitiv: -s, til og på',
    catalogKey: 'nb:possessive.genitive',
    exercises: {
      move: [
        '554d4cc7-9316-50eb-b560-c8790cd9eaf6',
        '3b2d7173-f44b-55f8-9620-9b05a1e7ce7e',
        '0a6e38d1-a543-5840-9a30-108fcb0c4162',
        'a9c03471-357b-5b9b-b257-78be5d31e788',
      ],
      add: ['d82cfad8-5110-5186-bc7d-85bca2fc1cad'],
      drop: [],
    },
  },
  {
    course: 'norsk_b1',
    rule: RELATIVE,
    from: 'som-subject-object',
    atom: 'som-omission',
    title: 'Når «som» kan sløyfes',
    narrowedNote: '«som» as the subject or the object of a relative clause.',
    catalogKey: 'nb:relative.som-omission',
    exercises: {
      move: [
        '260ae358-9f47-5165-883e-45358b1678ae',
        'b47c7b22-8430-52a2-be43-3e07b1cf89ba',
        '57ae126e-6aae-5861-8a34-0f2dad45831f',
        '50bd76d9-49e8-5331-8e8a-4b755df3a6f4',
      ],
      add: [],
      drop: [],
    },
  },
];
