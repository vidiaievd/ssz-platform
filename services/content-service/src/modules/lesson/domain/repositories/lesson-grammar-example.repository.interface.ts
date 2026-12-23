export const LESSON_GRAMMAR_EXAMPLE_REPOSITORY = Symbol('LESSON_GRAMMAR_EXAMPLE_REPOSITORY');

/** An atom as it can be put on a lesson. */
export interface ExampleAtom {
  /**
   * What to store: a living course atom's uuid, else the living catalogue key the written id leads
   * to — a retired course atom or a replaced catalogue atom is not written back.
   */
  atomId: string;
  /** The catalogue key behind it, or null: two ids with one key are one fact. */
  catalogAtomId: string | null;
  language: string;
}

/** A place in the lesson's text that shows the atom's rule. */
export interface GrammarExamplePlace {
  variantId: string;
  spanId: string;
  paragraphIndex: number;
  charStart: number;
  charEnd: number;
  text: string;
}

export interface GrammarExampleView {
  atomId: string;
  catalogAtomId: string | null;
  /** The course atom's own title, or the catalogue's in the asked language; null when broken. */
  title: string | null;
  /** The catalogue's level; a course atom without a link has none. */
  level: string | null;
  /** The atom is gone and leads nowhere. */
  broken: boolean;
  rules: Array<{ ruleId: string; title: string }>;
  places: GrammarExamplePlace[];
}

export interface ILessonGrammarExampleRepository {
  /** By written id; an id that names nothing usable is absent. */
  resolveAtoms(writtenIds: readonly string[]): Promise<Map<string, ExampleAtom>>;

  replace(lessonId: string, atomIds: readonly string[], userId: string): Promise<void>;

  describe(lessonId: string, locale: string): Promise<GrammarExampleView[]>;
}
