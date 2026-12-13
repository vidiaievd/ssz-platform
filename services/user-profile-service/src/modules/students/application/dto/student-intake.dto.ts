// Application-level shape of the questionnaire as read back (plan 97, step 7) — no HTTP decorators.

export interface StudentIntakeGoalDto {
  goal: string;
  goalDetail: string | null;
  goalNote: string | null;
}

export interface StudentIntakeLanguageDto {
  code: string;
  /** `null` = «I don't know». */
  level: string | null;
  /** The learner's order, the first is the main goal (plan 91, П-22); empty — added before the questionnaire. */
  goals: StudentIntakeGoalDto[];
  /** The main goal again, for clients that know one goal only. */
  goal: string | null;
  goalDetail: string | null;
  goalNote: string | null;
  /** `YYYY-MM-DD`. */
  deadline: string | null;
}

export interface StudentIntakeDto {
  /** `null` = the learner has not answered the questionnaire yet (the clients open onboarding). */
  onboardingCompletedAt: string | null;
  displayName: string;
  uiLocale: string;
  /** `null` = AI explains in the interface language. */
  explanationLanguage: string | null;
  nativeLanguage: string | null;
  languages: StudentIntakeLanguageDto[];
  languagesOfInterest: string[];
  /** Main interests (plan 91, П-22б). */
  interests: string[];
  extraInterests: string[];
  interestNote: string | null;
  /** The own interest is an extra one; `false` when there is none. */
  interestNoteExtra: boolean;
  dailyGoalMin: number | null;
}
