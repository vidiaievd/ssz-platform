import { ExerciseEntity } from './exercise.entity.js';
import { DifficultyLevel } from '../../../container/domain/value-objects/difficulty-level.vo.js';
import { Visibility } from '../../../container/domain/value-objects/visibility.vo.js';
import { ExerciseTemplateEntity } from '../../../exercise-template/domain/entities/exercise-template.entity.js';
import { ExerciseDomainError } from '../exceptions/exercise-domain.exceptions.js';

const LIVE_AT = new Date('2026-08-05T10:00:00.000Z');

function makeExercise(): ExerciseEntity {
  return ExerciseEntity.reconstitute('exercise-1', {
    exerciseTemplateId: 'template-1',
    templateCode: 'word_bank_gap_fill',
    title: null,
    targetLanguage: 'nb',
    sourceLanguage: 'ru',
    difficultyLevel: DifficultyLevel.B1,
    content: { sentences: ['live'] },
    expectedAnswers: { feedback: { a: 'live' } },
    answerCheckSettings: null,
    ownerUserId: 'user-1',
    ownerSchoolId: null,
    visibility: Visibility.PUBLIC,
    estimatedDurationSeconds: 60,
    createdAt: LIVE_AT,
    updatedAt: LIVE_AT,
    deletedAt: null,
    draft: null,
    skillOverride: null,
    instructions: null,
  });
}

describe('ExerciseEntity drafts', () => {
  it('keeps an edited document away from the live columns', () => {
    const exercise = makeExercise();

    exercise.update({ content: { sentences: ['edited'] } });

    // What a student is served is untouched — the whole point of the split.
    expect(exercise.content).toEqual({ sentences: ['live'] });
    expect(exercise.authoringContent).toEqual({ sentences: ['edited'] });
    expect(exercise.hasDraft).toBe(true);
  });

  it('materialises the untouched half of the document into the draft', () => {
    // Publishing copies the draft wholesale, so a draft holding only the edited
    // half would release the edit and silently wipe the rest.
    const exercise = makeExercise();

    exercise.update({ content: { sentences: ['edited'] } });

    expect(exercise.draft?.expectedAnswers).toEqual({ feedback: { a: 'live' } });
  });

  it('builds the next draft on the last one, not on the live document', () => {
    const exercise = makeExercise();

    exercise.update({ content: { sentences: ['first'] } });
    exercise.update({ expectedAnswers: { feedback: { a: 'second' } } });

    expect(exercise.authoringContent).toEqual({ sentences: ['first'] });
    expect(exercise.authoringExpectedAnswers).toEqual({ feedback: { a: 'second' } });
  });

  it('leaves nothing pending when an edit is walked back', () => {
    const exercise = makeExercise();

    exercise.update({ content: { sentences: ['edited'] } });
    exercise.update({ content: { sentences: ['live'] } });

    expect(exercise.hasDraft).toBe(false);
  });

  it('moves the authoring token with the draft, not the live row', () => {
    const exercise = makeExercise();

    exercise.update({ content: { sentences: ['edited'] } });

    expect(exercise.updatedAt).toEqual(LIVE_AT);
    expect(exercise.contentUpdatedAt).not.toEqual(LIVE_AT);
  });

  it('keeps metadata live: it is not what a student reads', () => {
    const exercise = makeExercise();

    exercise.update({ estimatedDurationSeconds: 120 });

    expect(exercise.estimatedDurationSeconds).toBe(120);
    expect(exercise.hasDraft).toBe(false);
  });

  it('releases the draft on promotion and leaves nothing behind', () => {
    const exercise = makeExercise();
    exercise.update({ content: { sentences: ['edited'] } });

    expect(exercise.promoteDraft()).toBe(true);

    expect(exercise.content).toEqual({ sentences: ['edited'] });
    expect(exercise.hasDraft).toBe(false);
  });

  it('reports nothing to promote when no edit is waiting', () => {
    expect(makeExercise().promoteDraft()).toBe(false);
  });

  it('restores what students see when a draft is discarded', () => {
    const exercise = makeExercise();
    exercise.update({ content: { sentences: ['edited'] } });

    exercise.discardDraft();

    expect(exercise.authoringContent).toEqual({ sentences: ['live'] });
  });
});

describe('ExerciseEntity title', () => {
  // Plan 39, B8: a label, like a lesson's title — not part of the document a student
  // is graded on, so it does not wait for a publish.
  it('lands on the live row rather than in the draft', () => {
    const exercise = makeExercise();

    exercise.update({ title: 'Kjønn på substantiv' });

    expect(exercise.title).toBe('Kjønn på substantiv');
    expect(exercise.hasDraft).toBe(false);
    expect(exercise.updatedAt.getTime()).toBeGreaterThan(LIVE_AT.getTime());
  });

  it('trims the title, and a blank one clears it', () => {
    const exercise = makeExercise();

    exercise.update({ title: '  Kjønn  ' });
    expect(exercise.title).toBe('Kjønn');

    exercise.update({ title: '   ' });
    expect(exercise.title).toBeNull();
  });

  it('reports nothing when the title did not change', () => {
    const exercise = makeExercise();
    exercise.update({ title: 'Kjønn' });
    exercise.clearDomainEvents();

    exercise.update({ title: ' Kjønn ' });

    expect(exercise.getDomainEvents()).toHaveLength(0);
  });
});

describe('ExerciseEntity skill axes override', () => {
  it('records the author\'s word with the marker that makes it readable', () => {
    const exercise = makeExercise();

    exercise.setSkillOverride({ skills: ['listening'], focus: ['grammar'] });

    expect(exercise.skillOverride?.skills).toEqual(['listening']);
    expect(exercise.skillOverride?.focus).toEqual(['grammar']);
    expect(exercise.skillOverride?.setAt).toBeInstanceOf(Date);
  });

  it('keeps "counts towards nothing" apart from "nobody has said"', () => {
    // Two empty lists with the marker set is a statement about a warm-up; withdrawing
    // the override is not. Without the marker the database could not tell them apart,
    // and every derived axis would be one empty save away from being lost.
    const exercise = makeExercise();

    exercise.setSkillOverride({ skills: [], focus: [] });
    expect(exercise.skillOverride).not.toBeNull();
    expect(exercise.skillOverride?.skills).toEqual([]);

    exercise.setSkillOverride(null);
    expect(exercise.skillOverride).toBeNull();
  });

  it('lands on the live row rather than waiting in the draft', () => {
    // The axes are not something a student reads: they are how the catalogue describes
    // itself. Holding them until a publish would leave the coverage report disagreeing
    // with the correction its author had just made.
    const exercise = makeExercise();

    exercise.setSkillOverride({ skills: ['written'], focus: [] });

    expect(exercise.hasDraft).toBe(false);
    expect(exercise.updatedAt.getTime()).toBeGreaterThan(LIVE_AT.getTime());
  });

  it('refuses to speak for a deleted exercise', () => {
    const exercise = makeExercise();
    exercise.softDelete();

    const result = exercise.setSkillOverride({ skills: ['reading'], focus: [] });

    expect(result.isFail).toBe(true);
  });
});

describe('ExerciseEntity source language (plan 100, Р3)', () => {
  const template = ExerciseTemplateEntity.reconstitute('template-1', {
    code: 'word_bank_gap_fill',
    name: 'Gap fill',
    description: null,
    contentSchema: { type: 'object' },
    answerSchema: { type: 'object' },
    defaultCheckSettings: null,
    supportedLanguages: null,
    isActive: true,
    createdAt: LIVE_AT,
  });
  const create = (sourceLanguage?: string) =>
    ExerciseEntity.create(
      {
        exerciseTemplateId: 'template-1',
        templateCode: 'word_bank_gap_fill',
        targetLanguage: 'nb',
        sourceLanguage,
        difficultyLevel: DifficultyLevel.A1,
        content: {},
        expectedAnswers: {},
        ownerUserId: 'user-1',
        visibility: Visibility.PUBLIC,
      },
      template,
    );

  it('keeps the language the author writes in', () => {
    const result = create('ru');

    expect(result.isOk && result.value.sourceLanguage).toBe('ru');
  });

  it('takes the platform default when the client names none', () => {
    const result = create();

    expect(result.isOk && result.value.sourceLanguage).toBe('uk');
  });

  it('refuses a code outside the explanation languages', () => {
    const result = create('ua');

    expect(result.isFail && result.error).toBe(ExerciseDomainError.INVALID_SOURCE_LANGUAGE);
  });
});
