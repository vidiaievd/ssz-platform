import type { CardFacts } from '../../domain/knowledge-state.js';

export interface LearnerCard extends CardFacts {
  /** A catalogue key (or a course atom's uuid) of a rule, a vocabulary item's id of a word. */
  contentId: string;
}

export interface LearnerCards {
  rules: LearnerCard[];
  words: LearnerCard[];
}

export const LEARNER_CARD_READER = Symbol('ILearnerCardReader');

/**
 * What the learner's cards say, for the profile. A card hidden by a merge is left out — the one
 * that stayed speaks for both (plan 101, Р7). A suspended one is in: putting a card away does not
 * change what the learner remembers.
 */
export interface ILearnerCardReader {
  cardsOf(userId: string): Promise<LearnerCards>;
}
