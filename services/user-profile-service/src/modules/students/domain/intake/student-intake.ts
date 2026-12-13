import {
  checkLearnerGoals,
  checkLearnerInterests,
  INTAKE_LEVELS,
  type LearnerGoalAnswer,
  type LearnerGoalsProblem,
  type LearnerInterestsProblem,
} from '@ssz/contracts';
import { Result } from '../../../../shared/kernel/result.js';
import type { CefrLevel, TargetLanguage } from '../value-objects/target-language.vo.js';

/** Interface languages of the web and VoxOrd. */
export const INTAKE_UI_LOCALES = ['uk', 'ru', 'nb', 'en'] as const;

const LANGUAGE_CODE = /^[a-z]{2,3}$/;
const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** One studied language as the questionnaire answers it (screens 2–4). */
export interface IntakeLanguageAnswer {
  code: string;
  /** `null` = «I don't know» (a placement test later). */
  level: string | null;
  /** The learner's order — the first is the main goal (plan 91, П-22). */
  goals: LearnerGoalAnswer[];
  deadline?: string | null;
}

/** The whole questionnaire (plan 97, §4) in one request. */
export interface StudentIntakeAnswers {
  displayName: string;
  uiLocale: string;
  explanationLanguage: string;
  nativeLanguage: string;
  languages: IntakeLanguageAnswer[];
  languagesOfInterest?: string[];
  /** Main interests (plan 91, П-22б). */
  interests?: string[];
  extraInterests?: string[];
  interestNote?: string | null;
  /** The own interest is an extra one. */
  interestNoteExtra?: boolean;
  dailyGoalMin: number;
}

/** The answers once checked and normalised — what the profile stores. */
export interface StudentIntake {
  displayName: string;
  uiLocale: string;
  explanationLanguage: string;
  nativeLanguage: string;
  targetLanguages: TargetLanguage[];
  languagesOfInterest: string[];
  interests: string[];
  extraInterests: string[];
  interestNote: string | undefined;
  interestNoteExtra: boolean;
  dailyGoalMin: number;
}

export type IntakeProblemCode =
  | 'DISPLAY_NAME_REQUIRED'
  | 'UI_LOCALE_UNKNOWN'
  | 'LANGUAGE_CODE_INVALID'
  | 'LANGUAGES_REQUIRED'
  | 'LANGUAGE_REPEATED'
  | 'LEVEL_UNKNOWN'
  | 'DEADLINE_INVALID'
  | 'DAILY_GOAL_INVALID'
  | LearnerGoalsProblem
  | LearnerInterestsProblem;

export interface IntakeProblem {
  code: IntakeProblemCode;
  /** Which answer, e.g. `languages[1].goals[0].goalDetail`. */
  field: string;
}

const DISPLAY_NAME_MAX = 100;

/**
 * Checks the questionnaire against Р12–Р13: name, both languages of the learner, at least one
 * studied language with a level (or «I don't know»), at least one goal (the first is the main one,
 * plan 91, П-22) and minutes a day are required; the
 * deadline and interests may be left for later. Normalises what it keeps: trimmed texts, empty
 * notes dropped, wished-for languages that are also studied dropped.
 */
export function checkStudentIntake(answers: StudentIntakeAnswers): Result<StudentIntake, IntakeProblem> {
  const fail = (code: IntakeProblemCode, field: string) => Result.err<IntakeProblem>({ code, field });

  const displayName = answers.displayName.trim();
  if (displayName === '' || displayName.length > DISPLAY_NAME_MAX) return fail('DISPLAY_NAME_REQUIRED', 'displayName');
  if (!(INTAKE_UI_LOCALES as readonly string[]).includes(answers.uiLocale)) return fail('UI_LOCALE_UNKNOWN', 'uiLocale');
  if (!LANGUAGE_CODE.test(answers.explanationLanguage)) return fail('LANGUAGE_CODE_INVALID', 'explanationLanguage');
  if (!LANGUAGE_CODE.test(answers.nativeLanguage)) return fail('LANGUAGE_CODE_INVALID', 'nativeLanguage');

  if (answers.languages.length === 0) return fail('LANGUAGES_REQUIRED', 'languages');
  const targetLanguages: TargetLanguage[] = [];
  for (const [i, lang] of answers.languages.entries()) {
    const at = `languages[${i}]`;
    if (!LANGUAGE_CODE.test(lang.code)) return fail('LANGUAGE_CODE_INVALID', `${at}.code`);
    if (targetLanguages.some((l) => l.languageCode === lang.code)) return fail('LANGUAGE_REPEATED', `${at}.code`);
    if (lang.level !== null && !(INTAKE_LEVELS as readonly string[]).includes(lang.level)) {
      return fail('LEVEL_UNKNOWN', `${at}.level`);
    }
    const goals = checkLearnerGoals(lang.code, lang.goals);
    if (goals !== null) {
      const where = goals.index === null ? `${at}.goals` : `${at}.goals[${goals.index}].${goalField(goals.problem)}`;
      return fail(goals.problem, where);
    }
    const deadline = lang.deadline ?? null;
    if (deadline !== null && !isCalendarDay(deadline)) return fail('DEADLINE_INVALID', `${at}.deadline`);

    targetLanguages.push({
      languageCode: lang.code,
      level: (lang.level ?? undefined) as CefrLevel | undefined,
      goals: lang.goals.map((g) => {
        const note = g.goalNote?.trim();
        return { goal: g.goal, goalDetail: g.goalDetail ?? undefined, goalNote: note ? note : undefined };
      }),
      deadline: deadline ?? undefined,
    });
  }

  const studied = new Set(targetLanguages.map((l) => l.languageCode));
  const languagesOfInterest: string[] = [];
  for (const [i, code] of (answers.languagesOfInterest ?? []).entries()) {
    if (!LANGUAGE_CODE.test(code)) return fail('LANGUAGE_CODE_INVALID', `languagesOfInterest[${i}]`);
    if (!studied.has(code) && !languagesOfInterest.includes(code)) languagesOfInterest.push(code);
  }

  const interests = [...new Set(answers.interests ?? [])];
  const extraInterests = [...new Set(answers.extraInterests ?? [])];
  const interestNote = answers.interestNote?.trim() || undefined;
  const interestNoteExtra = !!interestNote && (answers.interestNoteExtra ?? false);
  const interestsProblem = checkLearnerInterests({ interests, extraInterests, interestNote, interestNoteExtra });
  if (interestsProblem !== null) return fail(interestsProblem.problem, interestsProblem.field);

  // The clients offer 5 / 10 / 20 / 30+; the range is the preference's (1–240), so a goal the
  // phone saved earlier survives a re-answered questionnaire.
  if (!Number.isInteger(answers.dailyGoalMin) || answers.dailyGoalMin < 1 || answers.dailyGoalMin > 240) {
    return fail('DAILY_GOAL_INVALID', 'dailyGoalMin');
  }

  return Result.ok({
    displayName,
    uiLocale: answers.uiLocale,
    explanationLanguage: answers.explanationLanguage,
    nativeLanguage: answers.nativeLanguage,
    targetLanguages,
    languagesOfInterest,
    interests,
    extraInterests,
    interestNote,
    interestNoteExtra,
    dailyGoalMin: answers.dailyGoalMin,
  });
}

function goalField(problem: LearnerGoalsProblem): string {
  if (problem === 'GOAL_UNKNOWN' || problem === 'GOAL_REPEATED') return 'goal';
  return problem.startsWith('GOAL_NOTE') ? 'goalNote' : 'goalDetail';
}

function isCalendarDay(value: string): boolean {
  if (!CALENDAR_DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
