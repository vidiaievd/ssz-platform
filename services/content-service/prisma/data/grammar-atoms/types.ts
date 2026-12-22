// Shape of a language's grammar catalogue (plan 101, session G1) — data of seed-grammar-catalog.ts.
//
// A catalogue key is `<language>:<topic>.<atom>` (`nb:passive.s-form`). It is the address a
// learner's card, evidence and exercise targets are kept under, so it NEVER changes: rename
// the texts, move the level, but retire a key only through `replaced_by_id` (decision Р9).

export type GrammarCatalogLocale = 'en' | 'nb' | 'ru' | 'uk';

export const GRAMMAR_CATALOG_LOCALES: readonly GrammarCatalogLocale[] = ['en', 'nb', 'ru', 'uk'];

/** Member names of the Prisma enum `GrammarTopic`, not its database values. */
export type GrammarCatalogCategory =
  | 'VERBS'
  | 'NOUNS'
  | 'ADJECTIVES'
  | 'ADVERBS'
  | 'PRONOUNS'
  | 'ARTICLES'
  | 'PREPOSITIONS'
  | 'CONJUNCTIONS'
  | 'WORD_ORDER'
  | 'TENSES'
  | 'CASES'
  | 'MOOD'
  | 'VOICE'
  | 'NUMERALS'
  | 'OTHER';

export type GrammarCatalogLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface GrammarCatalogAtomText {
  title: string;
  /** One line: the rule and an example, for the author's list and the learner's card. */
  summary: string;
}

export interface GrammarCatalogAtomSeed {
  /** Last part of the key. Lowercase latin, digits and hyphens. */
  slug: string;
  /** Usually introduced at — advice to the author, never a gate (decision Р13). */
  level: GrammarCatalogLevel;
  texts: Record<GrammarCatalogLocale, GrammarCatalogAtomText>;
  /**
   * The full key of the atom that replaced this one (decision Р9). The retired atom stays in the
   * file for good; the target must be a live atom of the same language.
   */
  replacedBy?: string;
}

export interface GrammarCatalogTopicSeed {
  /** Middle part of the key. Order of topics and atoms in the file is their `position`. */
  slug: string;
  category: GrammarCatalogCategory;
  titles: Record<GrammarCatalogLocale, string>;
  atoms: readonly GrammarCatalogAtomSeed[];
}

export interface GrammarCatalogSeed {
  language: string;
  topics: readonly GrammarCatalogTopicSeed[];
}

/** `nb:passive.s-form`. */
export function grammarCatalogKey(language: string, topic: string, atom: string): string {
  return `${language}:${topic}.${atom}`;
}
