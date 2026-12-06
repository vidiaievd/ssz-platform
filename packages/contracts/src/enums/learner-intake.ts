/**
 * The learner's onboarding questionnaire (plan 97, §4, Р12): goals, work fields, exams per language,
 * interests and the daily rhythm. The database stores the codes; the clients word them in their own
 * locales. Adding a code here needs no migration — but every client must word it before it is shown.
 */

/** Why the learner studies a language (screen 4). */
export const LearnerGoal = {
  EXAM: 'exam',
  WORK: 'work',
  LIFE: 'life',
  STUDY: 'study',
  PERSONAL: 'personal',
} as const;

export type LearnerGoal = (typeof LearnerGoal)[keyof typeof LearnerGoal];

export const LEARNER_GOALS: readonly LearnerGoal[] = Object.values(LearnerGoal);

/** The field of work behind the `work` goal. `other` carries a short text. */
export const WORK_FIELDS = ['it', 'health', 'construction', 'care', 'other'] as const;

export type WorkField = (typeof WORK_FIELDS)[number];

/** Any exam not on the language's list; carries a short text. Allowed for every language. */
export const OTHER_EXAM = 'other';

/**
 * Exams offered per target language (checked against HK-dir and Folkeuniversitetet, 03.12.2026):
 * - `norskproven_a2_b1`, `norskproven_b1_b2` — HK-dir's Norskprøven (A1–B2 test) at those levels;
 * - `norskproven_c1` — HK-dir's «Norskprøven C1 – høyere akademisk nivå», which took over HK-dir's
 *   part of the former «Test i norsk – høyere nivå» in 2022;
 * - `bergenstesten` — «Test i norsk – høyere nivå» (B2 / C1) as Folkeuniversitetet still runs it;
 * - English: IELTS, Cambridge B2 First, C1 Advanced.
 * A language without a list offers `other` only.
 */
export const EXAMS_BY_LANGUAGE: Readonly<Record<string, readonly string[]>> = {
  nb: ['norskproven_a2_b1', 'norskproven_b1_b2', 'norskproven_c1', 'bergenstesten'],
  en: ['ielts', 'cambridge_b2_first', 'cambridge_c1_advanced'],
};

/** The exams a learner of `language` may pick, `other` last. */
export function examsFor(language: string): readonly string[] {
  return [...(EXAMS_BY_LANGUAGE[language] ?? []), OTHER_EXAM];
}

/** Self-assessed level (screen 3). `null` in the answer means «I don't know» (a placement test later). */
export const INTAKE_LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'] as const;

export type IntakeLevel = (typeof INTAKE_LEVELS)[number];

/** Topics the tutor of plan 94 talks about (screen 5). */
export const LEARNER_INTERESTS = [
  'work',
  'family',
  'travel',
  'news',
  'sport',
  'technology',
  'cooking',
  'culture',
  'nature',
  'books',
] as const;

export type LearnerInterest = (typeof LEARNER_INTERESTS)[number];

/** Minutes a day (screen 6); 30 stands for «30+». */
export const DAILY_GOAL_OPTIONS = [5, 10, 20, 30] as const;

export const INTAKE_LIMITS = {
  /** Text of `other` exam / work field. */
  goalNote: 60,
  /** The learner's own interest. */
  interestNote: 40,
  /**
   * Main interests, the learner's own one counted among them when it is main (plan 91, П-22б).
   * Extra interests have no limit of their own — at most the whole list and the own one.
   */
  mainInterests: 3,
} as const;

/** Why one goal is refused; `null` when it is consistent. */
export type LearnerGoalProblem =
  | 'GOAL_UNKNOWN'
  | 'GOAL_DETAIL_REQUIRED'
  | 'GOAL_DETAIL_NOT_ALLOWED'
  | 'GOAL_DETAIL_UNKNOWN'
  | 'GOAL_NOTE_REQUIRED'
  | 'GOAL_NOTE_NOT_ALLOWED'
  | 'GOAL_NOTE_TOO_LONG';

/**
 * One rule for the server and the clients: `exam` needs an exam of the language, `work` a field;
 * the other goals take no detail. A note goes with `other` only, and `other` needs one.
 */
export function checkLearnerGoal(input: {
  language: string;
  goal: string;
  goalDetail?: string | null;
  goalNote?: string | null;
}): LearnerGoalProblem | null {
  const detail = input.goalDetail ?? null;
  const note = input.goalNote?.trim() ? input.goalNote.trim() : null;

  if (!(LEARNER_GOALS as readonly string[]).includes(input.goal)) return 'GOAL_UNKNOWN';

  const choices: readonly string[] | null =
    input.goal === LearnerGoal.EXAM ? examsFor(input.language) : input.goal === LearnerGoal.WORK ? WORK_FIELDS : null;
  if (choices === null) {
    if (detail !== null) return 'GOAL_DETAIL_NOT_ALLOWED';
    return note !== null ? 'GOAL_NOTE_NOT_ALLOWED' : null;
  }
  if (detail === null) return 'GOAL_DETAIL_REQUIRED';
  if (!choices.includes(detail)) return 'GOAL_DETAIL_UNKNOWN';
  if (detail === 'other') {
    if (note === null) return 'GOAL_NOTE_REQUIRED';
    return note.length > INTAKE_LIMITS.goalNote ? 'GOAL_NOTE_TOO_LONG' : null;
  }
  return note !== null ? 'GOAL_NOTE_NOT_ALLOWED' : null;
}

/** One goal of a studied language as the questionnaire answers it. */
export interface LearnerGoalAnswer {
  goal: string;
  goalDetail?: string | null;
  goalNote?: string | null;
}

/** Why the goals of a language are refused: one goal's problem, or the set's. */
export type LearnerGoalsProblem = LearnerGoalProblem | 'GOALS_REQUIRED' | 'GOAL_REPEATED';

/**
 * The goals of one studied language (plan 91, П-22): the first is the main one (course choice reads
 * it), the others stand beside it (the tutor of plan 94 reads them all). At least one, none twice;
 * each takes its own detail by `checkLearnerGoal`. `index` — which goal, `null` for the set.
 */
export function checkLearnerGoals(
  language: string,
  goals: readonly LearnerGoalAnswer[],
): { problem: LearnerGoalsProblem; index: number | null } | null {
  if (goals.length === 0) return { problem: 'GOALS_REQUIRED', index: null };
  const seen = new Set<string>();
  for (const [index, goal] of goals.entries()) {
    if (seen.has(goal.goal)) return { problem: 'GOAL_REPEATED', index };
    seen.add(goal.goal);
    const problem = checkLearnerGoal({ language, ...goal });
    if (problem !== null) return { problem, index };
  }
  return null;
}

/** The learner's interests as stored: main ones, extra ones, and the own one on either side. */
export interface LearnerInterestsAnswer {
  interests: readonly string[];
  extraInterests: readonly string[];
  interestNote?: string | null;
  /** The own interest is an extra one; `false` (or no note) — a main one. */
  interestNoteExtra?: boolean;
}

export type LearnerInterestsProblem =
  | 'INTERESTS_UNKNOWN'
  | 'INTEREST_REPEATED'
  | 'INTERESTS_TOO_MANY'
  | 'INTEREST_NOTE_TOO_LONG';

/**
 * Interests (plan 91, П-22б): up to three main ones, the own one counted among them when it is main;
 * extra ones without a limit. Every tag from `LEARNER_INTERESTS`, none on both sides or twice.
 * `field` — `interests`, `extraInterests` or `interestNote`.
 */
export function checkLearnerInterests(
  input: LearnerInterestsAnswer,
): { problem: LearnerInterestsProblem; field: 'interests' | 'extraInterests' | 'interestNote' } | null {
  const known = LEARNER_INTERESTS as readonly string[];
  if (input.interests.some((tag) => !known.includes(tag))) return { problem: 'INTERESTS_UNKNOWN', field: 'interests' };
  if (input.extraInterests.some((tag) => !known.includes(tag))) {
    return { problem: 'INTERESTS_UNKNOWN', field: 'extraInterests' };
  }
  const all = [...input.interests, ...input.extraInterests];
  if (new Set(all).size !== all.length) {
    const inMain = new Set(input.interests).size !== input.interests.length;
    return { problem: 'INTEREST_REPEATED', field: inMain ? 'interests' : 'extraInterests' };
  }
  const note = input.interestNote?.trim() ?? '';
  if (note.length > INTAKE_LIMITS.interestNote) return { problem: 'INTEREST_NOTE_TOO_LONG', field: 'interestNote' };
  const noteIsMain = note !== '' && !input.interestNoteExtra;
  if (input.interests.length + (noteIsMain ? 1 : 0) > INTAKE_LIMITS.mainInterests) {
    return { problem: 'INTERESTS_TOO_MANY', field: 'interests' };
  }
  return null;
}

/** Stands for the learner's own interest in an order of choices (`splitInterests`, `orderOfInterests`). */
export const OWN_INTEREST = '~own';

/**
 * The clients keep interests in the order they were chosen; the first three are main, the rest extra
 * (plan 91, П-22б). `OWN_INTEREST` in the order is the learner's own one. Repeats are dropped.
 */
export function splitInterests(order: readonly string[]): {
  interests: string[];
  extraInterests: string[];
  interestNoteExtra: boolean;
} {
  const unique = [...new Set(order)];
  const main = unique.slice(0, INTAKE_LIMITS.mainInterests);
  const extra = unique.slice(INTAKE_LIMITS.mainInterests);
  return {
    interests: main.filter((i) => i !== OWN_INTEREST),
    extraInterests: extra.filter((i) => i !== OWN_INTEREST),
    interestNoteExtra: extra.includes(OWN_INTEREST),
  };
}

/** The order of choices a saved answer reads back as: main ones (own one last), then extra ones. */
export function orderOfInterests(saved: LearnerInterestsAnswer): string[] {
  const hasNote = !!saved.interestNote?.trim();
  return [
    ...saved.interests,
    ...(hasNote && !saved.interestNoteExtra ? [OWN_INTEREST] : []),
    ...saved.extraInterests,
    ...(hasNote && saved.interestNoteExtra ? [OWN_INTEREST] : []),
  ];
}
