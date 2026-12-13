import { OWN_INTEREST, splitInterests } from '@ssz/contracts';
import type { StudentIntakeAnswers } from '../../domain/intake/student-intake.js';
import type { StudentIntakeRequestDto } from './student-intake.request.dto.js';

/**
 * The request as the questionnaire's answers. Clients before plan 91, П-22 / П-22б send one `goal`
 * per language and up to five interests in one list; both are still taken: the one goal is the
 * main goal, and the list is read in the order chosen — the first three main, the rest (and the
 * own interest when three tags came before it) extra, as the migration split the saved answers.
 */
export function answersFromRequest(
  dto: StudentIntakeRequestDto,
): StudentIntakeAnswers {
  const oldInterests = dto.extraInterests === undefined;
  const note = dto.interestNote?.trim() ? dto.interestNote : null;
  const split = oldInterests
    ? splitInterests([
        ...(dto.interests ?? []),
        ...(note ? [OWN_INTEREST] : []),
      ])
    : null;

  return {
    displayName: dto.displayName,
    uiLocale: dto.uiLocale,
    explanationLanguage: dto.explanationLanguage,
    nativeLanguage: dto.nativeLanguage,
    languages: dto.languages.map((l) => ({
      code: l.code,
      level: l.level ?? null,
      goals:
        l.goals?.map((g) => ({
          goal: g.goal,
          goalDetail: g.goalDetail ?? null,
          goalNote: g.goalNote ?? null,
        })) ??
        (l.goal
          ? [
              {
                goal: l.goal,
                goalDetail: l.goalDetail ?? null,
                goalNote: l.goalNote ?? null,
              },
            ]
          : []),
      deadline: l.deadline ?? null,
    })),
    languagesOfInterest: dto.languagesOfInterest,
    interests: split ? split.interests : dto.interests,
    extraInterests: split ? split.extraInterests : dto.extraInterests,
    interestNote: dto.interestNote ?? null,
    interestNoteExtra: split
      ? split.interestNoteExtra
      : (dto.interestNoteExtra ?? false),
    dailyGoalMin: dto.dailyGoalMin,
  };
}
