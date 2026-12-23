import { SetGrammarExamplesHandler } from './set-grammar-examples.handler.js';
import { SetGrammarExamplesCommand } from './set-grammar-examples.command.js';
import { LessonDomainError } from '../../../domain/exceptions/lesson-domain.exceptions.js';
import type { ILessonRepository } from '../../../domain/repositories/lesson.repository.interface.js';
import type { ILessonGrammarExampleRepository } from '../../../domain/repositories/lesson-grammar-example.repository.interface.js';

const KEY = 'nb:passive.s-form';

const KNOWN = new Map([
  ['own', { atomId: 'own', catalogAtomId: null, language: 'nb' }],
  ['linked', { atomId: 'linked', catalogAtomId: KEY, language: 'nb' }],
  ['retired', { atomId: KEY, catalogAtomId: KEY, language: 'nb' }],
  [KEY, { atomId: KEY, catalogAtomId: KEY, language: 'nb' }],
  ['english', { atomId: 'english', catalogAtomId: null, language: 'en' }],
]);

function makeHandler(lesson: unknown = { deletedAt: null, targetLanguage: 'nb' }) {
  const replace = jest.fn();
  const handler = new SetGrammarExamplesHandler(
    { findById: jest.fn().mockResolvedValue(lesson) } as unknown as ILessonRepository,
    {
      resolveAtoms: (ids: readonly string[]) =>
        Promise.resolve(new Map([...KNOWN].filter(([id]) => ids.includes(id)))),
      replace,
    } as unknown as ILessonGrammarExampleRepository,
  );
  const run = (...atomIds: string[]) =>
    handler.execute(new SetGrammarExamplesCommand('author', 'lesson-1', atomIds));
  return { run, replace };
}

describe('SetGrammarExamplesHandler (plan 101, step 37)', () => {
  it('stores the atoms in the given order, a retired one under its living address', async () => {
    const { run, replace } = makeHandler();
    expect((await run('retired', 'own')).isOk).toBe(true);
    expect(replace).toHaveBeenCalledWith('lesson-1', [KEY, 'own'], 'author');
  });

  it('empties the list', async () => {
    const { run, replace } = makeHandler();
    expect((await run()).isOk).toBe(true);
    expect(replace).toHaveBeenCalledWith('lesson-1', [], 'author');
  });

  it.each([
    ['more than three', ['a', 'b', 'c', 'd'], LessonDomainError.TOO_MANY_GRAMMAR_EXAMPLES],
    ['an unknown atom', ['own', 'nobody'], LessonDomainError.GRAMMAR_ATOM_NOT_FOUND],
    ['another language', ['english'], LessonDomainError.GRAMMAR_ATOM_OF_ANOTHER_LANGUAGE],
    ['one atom twice', ['own', 'own'], LessonDomainError.DUPLICATE_GRAMMAR_EXAMPLE],
    ['one fact under two addresses', ['linked', KEY], LessonDomainError.DUPLICATE_GRAMMAR_EXAMPLE],
  ])('refuses %s and writes nothing', async (_name, atomIds, error) => {
    const { run, replace } = makeHandler();
    const result = await run(...atomIds);
    expect(result.isFail).toBe(true);
    expect(result.error).toBe(error);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([null, { deletedAt: new Date(), targetLanguage: 'nb' }])(
    'finds no lesson that is missing or deleted',
    async (lesson) => {
      expect((await makeHandler(lesson).run('own')).error).toBe(LessonDomainError.LESSON_NOT_FOUND);
    },
  );
});
