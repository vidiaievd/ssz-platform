import { PROFILE_SETTINGS } from './profile-settings.js';

/**
 * What the platform can say about one rule or word (plan 105, Р2). `no_data` is a state of its
 * own: «we have not asked» is never shown as «does not know».
 */
export type KnowledgeState = 'no_data' | 'not_known' | 'learning' | 'known';

export interface CardFacts {
  stability: number;
  /** Null for a card nobody has answered yet. */
  lastReviewedAt: Date | null;
  /** The last right answer with nothing to choose from; kept on rule cards only. */
  lastRecalledAt: Date | null;
  /** The last wrong one. */
  lastRecallMissedAt: Date | null;
}

/**
 * A grammar rule: known when it is remembered for three weeks *and* the last answer given with
 * nothing to choose from was right (OQ-217, OQ-226). Picking the right form out of four is not using
 * it; and stability alone cannot tell, since a wrong typed answer (HARD) still lengthens it.
 *
 * `missedInTest` — asked by the level test, answered wrong or «I don't know», and no card since.
 */
export function ruleState(card: CardFacts | null, missedInTest = false): KnowledgeState {
  if (!card) return missedInTest ? 'not_known' : 'no_data';
  return isLasting(card) && recallsIt(card) ? 'known' : 'learning';
}

/**
 * A word: memory alone. Most of its reviews are the learner's own ratings on the card, which never
 * say how the word was answered, so a rule about recall would leave such words «learning» forever.
 */
export function wordState(card: CardFacts | null): KnowledgeState {
  if (!card) return 'no_data';
  return isLasting(card) ? 'known' : 'learning';
}

/** Whether the learner has answered anything about it: a card only added proves nothing yet. */
export function isChecked(state: KnowledgeState, card: CardFacts | null): boolean {
  return state === 'not_known' || (card !== null && card.lastReviewedAt !== null);
}

function recallsIt({ lastRecalledAt, lastRecallMissedAt }: CardFacts): boolean {
  if (!lastRecalledAt) return false;
  return !lastRecallMissedAt || lastRecalledAt.getTime() > lastRecallMissedAt.getTime();
}

function isLasting(card: CardFacts): boolean {
  return card.stability >= PROFILE_SETTINGS.knownStabilityDays;
}
