/** Whether a learner's take of a dictionary word would be heard now (plan 106, К3). */
export class WordCheckAccessQuery {
  constructor(
    readonly userId: string,
    /** The school whose `ai.practice` pays; null — the learner's own plan. */
    readonly schoolId: string | null,
    /** The learner's monthly ceiling at that school; null — none. */
    readonly perLearnerMonthlyCredits: number | null,
  ) {}
}
