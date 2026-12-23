jest.mock('../../generated/prisma/client.js', () => ({}));

import { decideTextLinks, type VersionRows } from '../../prisma/text-links.js';

const version = (containerId: string, ...items: string[]): VersionRows => ({
  containerId,
  title: containerId,
  items: items.map((item) => {
    const [itemType, itemId] = item.split(':');
    return { itemType, itemId };
  }),
});
const decide = (versions: VersionRows[], settled: string[] = []) =>
  decideTextLinks(versions, new Set(settled));

describe('decideTextLinks (plan 101, step 36)', () => {
  it('links every exercise of a module with one text and no rule', () => {
    const { pairs, modules, undecided } = decide([
      version('m', 'LESSON:l1', 'EXERCISE:e1', 'EXERCISE:e2', 'VOCABULARY_LIST:v'),
    ]);
    expect(pairs).toEqual([
      { exerciseId: 'e1', lessonId: 'l1' },
      { exerciseId: 'e2', lessonId: 'l1' },
    ]);
    expect(modules).toBe(1);
    expect(undecided).toEqual([]);
  });

  it.each([
    ['two texts', ['LESSON:l1', 'LESSON:l2', 'EXERCISE:e1'], { lessons: 2, rules: 0 }],
    [
      'a rule beside the text',
      ['LESSON:l1', 'GRAMMAR_RULE:r', 'EXERCISE:e1'],
      { lessons: 1, rules: 1 },
    ],
  ])('leaves a module with %s to a person', (_name, items, counts) => {
    const { pairs, undecided } = decide([version('m', ...items)]);
    expect(pairs).toEqual([]);
    expect(undecided).toEqual([expect.objectContaining({ ...counts, exerciseIds: ['e1'] })]);
  });

  it('has nothing to say about a module without a text', () => {
    expect(decide([version('m', 'EXERCISE:e1')])).toEqual({ pairs: [], modules: 0, undecided: [] });
  });

  it('leaves alone an exercise that already belongs to a rule or a text', () => {
    const { pairs } = decide([version('m', 'LESSON:l1', 'EXERCISE:e1', 'EXERCISE:e2')], ['e1']);
    expect(pairs.map((pair) => pair.exerciseId)).toEqual(['e2']);
  });

  it('counts a module once over its versions, and asks only for what neither decides', () => {
    const { pairs, modules, undecided } = decide([
      version('m', 'LESSON:l1', 'EXERCISE:e1'),
      version('m', 'LESSON:l1', 'LESSON:l2', 'EXERCISE:e1', 'EXERCISE:e3'),
      version('m', 'LESSON:l1', 'EXERCISE:e1'),
    ]);
    expect(pairs).toHaveLength(1);
    expect(modules).toBe(1);
    expect(undecided.map((row) => row.exerciseIds)).toEqual([['e3']]);
  });
});
