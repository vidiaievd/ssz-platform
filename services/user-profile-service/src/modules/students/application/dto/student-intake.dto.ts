// Application-level shape of the questionnaire as read back (plan 97, step 7) — no HTTP decorators.

export interface StudentIntakeLanguageDto {
  code: string;
  /** `null` = «I don't know». */
  level: string | null;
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
  interests: string[];
  interestNote: string | null;
  dailyGoalMin: number | null;
}
