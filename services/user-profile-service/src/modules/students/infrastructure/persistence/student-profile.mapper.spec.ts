import { extraGoalsOf, goalsOf } from './student-profile.mapper.js';

describe('goals of a studied language in their columns (plan 91, П-22)', () => {
  it('the main goal from its columns, the extra ones after it, and back', () => {
    const goals = goalsOf({
      goal: 'work',
      goalDetail: 'other',
      goalNote: 'logistikk',
      extraGoals: [
        { goal: 'life' },
        { goal: 'exam', goalDetail: 'norskproven_b1_b2' },
      ],
    });
    expect(goals).toEqual([
      { goal: 'work', goalDetail: 'other', goalNote: 'logistikk' },
      { goal: 'life', goalDetail: undefined, goalNote: undefined },
      { goal: 'exam', goalDetail: 'norskproven_b1_b2', goalNote: undefined },
    ]);
    expect(extraGoalsOf(goals)).toEqual([
      { goal: 'life' },
      { goal: 'exam', goalDetail: 'norskproven_b1_b2' },
    ]);
  });

  it('a language added before the questionnaire has no goals; a broken extra entry is skipped', () => {
    expect(goalsOf({ goal: null, extraGoals: [{ goal: 'life' }] })).toEqual([]);
    expect(
      goalsOf({ goal: 'life', extraGoals: [null, { detail: 'x' }, 'work'] }),
    ).toEqual([{ goal: 'life', goalDetail: undefined, goalNote: undefined }]);
    expect(extraGoalsOf(undefined)).toEqual([]);
  });
});
