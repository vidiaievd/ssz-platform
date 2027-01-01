import { planSpeechTargets } from '../../prisma/speech-task-targets.js';

const known = new Set(['be.raad', 'be.hoflig', 'forstaa.bekrefte']);
const dialogue = { key: 'x', template: 'read_aloud', content: { mode: 'dialogue' } };

describe('planSpeechTargets', () => {
  it('keeps the turn and both criteria', () => {
    expect(
      planSpeechTargets(
        { ...dialogue, speechTasks: [{ task: 'be.raad', item: 'p1', yes: 'a', partly: 'b' }] },
        known,
      ),
    ).toEqual([{ task: 'be.raad', item: 'p1', criteria: { yes: 'a', partly: 'b' } }]);
  });

  it('allows a task with no criteria yet', () => {
    const [target] = planSpeechTargets({ ...dialogue, speechTasks: [{ task: 'be.raad' }] }, known);
    expect(target.criteria).toBeNull();
  });

  it.each([
    [
      'reading aloud',
      { ...dialogue, content: { mode: 'read' }, speechTasks: [{ task: 'be.raad' }] },
    ],
    ['an unknown key', { ...dialogue, speechTasks: [{ task: 'be.nothing' }] }],
    ['half the criteria', { ...dialogue, speechTasks: [{ task: 'be.raad', yes: 'a' }] }],
    [
      'three tasks on one item',
      {
        ...dialogue,
        speechTasks: [{ task: 'be.raad' }, { task: 'be.hoflig' }, { task: 'forstaa.bekrefte' }],
      },
    ],
  ])('refuses %s', (_name, ex) => {
    expect(() => planSpeechTargets(ex, known)).toThrow();
  });
});
