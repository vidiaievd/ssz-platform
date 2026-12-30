import { CEFR_LEVELS, PROFILE_SETTINGS, type CefrLevel } from './profile-settings.js';
import { isChecked, type CardFacts, type KnowledgeState } from './knowledge-state.js';

export interface LevelCounts {
  level: CefrLevel;
  /** Answered about at least once, here or in the test. */
  checked: number;
  known: number;
  /** Has a card, not known yet — a card nobody has answered included, so it may exceed `checked`. */
  learning: number;
  notKnown: number;
}

/**
 * `too_little_data` — no level has enough checked. `not_confirmed` — the lowest checked level is
 * not known well enough. `not_built` — the platform does not measure this yet. `unavailable` —
 * a service did not answer, ask again.
 */
export type NoLevelReason = 'too_little_data' | 'not_confirmed' | 'not_built' | 'unavailable';

export interface LevelEstimate {
  level: CefrLevel | null;
  /** Null exactly when there is a level. */
  reason: NoLevelReason | null;
}

export const noLevel = (reason: NoLevelReason): LevelEstimate => ({ level: null, reason });

/** Counts per level, lowest first; a level nothing was counted at is left out. */
export function countByLevel(
  items: Iterable<{ level: CefrLevel; state: KnowledgeState; card: CardFacts | null }>,
): LevelCounts[] {
  const counts = new Map<CefrLevel, LevelCounts>();
  for (const { level, state, card } of items) {
    const at = counts.get(level) ?? { level, checked: 0, known: 0, learning: 0, notKnown: 0 };
    counts.set(level, at);
    if (isChecked(state, card)) at.checked += 1;
    if (state === 'known') at.known += 1;
    if (state === 'learning') at.learning += 1;
    if (state === 'not_known') at.notKnown += 1;
  }
  return CEFR_LEVELS.flatMap((level) => counts.get(level) ?? []);
}

/**
 * The level of a skill by the learner's works (plan 105, §3): the highest confirmed one. Going up
 * from the lowest, a level with too little checked is passed over — nobody asked about it — and one
 * that was checked and not confirmed stops the climb: that level comes first.
 */
export function estimateLevel(levels: readonly LevelCounts[]): LevelEstimate {
  let confirmed: CefrLevel | null = null;
  for (const level of CEFR_LEVELS) {
    const at = levels.find((counts) => counts.level === level);
    if (!at || at.checked < PROFILE_SETTINGS.minChecked) continue;
    if (at.known / at.checked < PROFILE_SETTINGS.confirmedShare) {
      return confirmed ? { level: confirmed, reason: null } : noLevel('not_confirmed');
    }
    confirmed = level;
  }
  return confirmed ? { level: confirmed, reason: null } : noLevel('too_little_data');
}
