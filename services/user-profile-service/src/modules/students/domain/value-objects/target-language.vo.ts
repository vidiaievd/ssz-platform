export const CefrLevel = {
  // A0 — a beginner who knows nothing yet (onboarding questionnaire, plan 97)
  A0: 'A0',
  A1: 'A1',
  A2: 'A2',
  B1: 'B1',
  B2: 'B2',
  C1: 'C1',
  C2: 'C2',
} as const;

export type CefrLevel = (typeof CefrLevel)[keyof typeof CefrLevel];

/** One reason the learner studies the language (plan 97, step 7; plan 91, П-22). */
export interface LanguageGoal {
  goal: string;
  /** Exam or work field code (`checkLearnerGoal` in @ssz/contracts). */
  goalDetail?: string;
  /** Text of an `other` exam or field. */
  goalNote?: string;
}

export interface TargetLanguage {
  languageCode: string;
  level?: CefrLevel;
  /**
   * The learner's order: the first is the main goal (course choice reads it), the others stand
   * beside it. Empty until the questionnaire is answered.
   */
  goals?: LanguageGoal[];
  /** Calendar day `YYYY-MM-DD`, one per language; absent = no deadline or not said. */
  deadline?: string;
}
