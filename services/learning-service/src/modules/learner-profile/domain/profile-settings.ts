/**
 * Every threshold of the learner profile (plan 105, Р9). Working numbers: there is no data yet to
 * check them on, the test group is to give it.
 */
export const PROFILE_SETTINGS = {
  /** A rule or a word is «known» from this FSRS stability on (OQ-217). */
  knownStabilityDays: 21,
  /** A level is judged only with this many of its rules or words checked. */
  minChecked: 10,
  /** …and confirmed when this share of the checked ones is known. */
  confirmedShare: 0.8,
  /** A sound whose stability is below this was missed the last time it was asked about. */
  weakSoundStabilityDays: 1,
} as const;

/** Lowest first — the order levels are judged in. */
export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export function isCefrLevel(value: string): value is CefrLevel {
  return (CEFR_LEVELS as readonly string[]).includes(value);
}
