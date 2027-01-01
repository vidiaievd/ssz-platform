import type { KnowledgeState } from '../domain/knowledge-state.js';
import type { CefrLevel } from '../domain/profile-settings.js';
import type { LevelCounts, LevelEstimate } from '../domain/skill-level.js';

/**
 * One picture of what a learner knows in a language, for the tutor, the level screen and the
 * course advice (plan 105). Computed on reading; nothing of it is stored, and reading it changes
 * nothing.
 */
export interface LearnerProfile {
  userId: string;
  language: string;
  /** Null when the language has no catalogue or content-service did not answer (`estimate` says which). */
  grammar: GrammarProfile | null;
  /** Null when content-service did not answer. Words of the learner's own lists are not counted. */
  vocabulary: { levels: LevelCounts[] } | null;
  /** Speech tasks, spoken and written apart — plan 103, S4. Null until it is built. */
  speech: null;
  /** Atom ids (`nb:kj`), without a level. */
  sounds: { weak: string[] };
  /** The level per skill by the learner's works; there is no overall one (Р3). */
  estimate: {
    grammar: LevelEstimate;
    vocabulary: LevelEstimate;
    speech: LevelEstimate;
    reading: LevelEstimate;
    listening: LevelEstimate;
  };
  /** Where the picture comes from. */
  sources: {
    /** The level test — plan 105, У4. Null until it is built or taken. */
    test: null;
    /** Null when the learner has answered nothing in this language yet. */
    works: { lastAnsweredAt: string } | null;
  };
}

export interface GrammarProfile {
  /** Every level the catalogue has rules at, untouched ones included. */
  levels: Array<LevelCounts & { total: number }>;
  /** The rules there is something to say about; every other rule of the catalogue is `no_data`. */
  atoms: Array<{ atomId: string; level: CefrLevel; state: Exclude<KnowledgeState, 'no_data'> }>;
}
