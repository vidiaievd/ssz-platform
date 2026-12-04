export const LEARNER_LANGUAGE_READER = Symbol('ILearnerLanguageReader');

/** The language a learner wants explanations in, from user-profile-service. */
export interface ILearnerLanguageReader {
  /**
   * The learner's own explanation language (plan 97, Р5), else the interface language
   * (`uiLocale`); a locale code (`en`, `nb`), or null when the learner has no profile.
   * Throws when unreadable.
   */
  explanationLanguage(userId: string): Promise<string | null>;
}
