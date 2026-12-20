import { DifficultyLevel } from '../../../../container/domain/value-objects/difficulty-level.vo.js';

export class GetLessonReaderContentQuery {
  constructor(
    public readonly lessonId: string,
    public readonly studentNativeLanguage: string,
    public readonly studentCurrentLevel: DifficultyLevel,
    public readonly studentKnownLanguages: string[],
    /**
     * Language of the glossary's translations — the learner's word-translation choice, which
     * need not be the interface language the variant is chosen by (plan 91, 1.8-165).
     * Absent → `studentNativeLanguage`, as before.
     */
    public readonly glossaryLanguage?: string,
  ) {}
}
