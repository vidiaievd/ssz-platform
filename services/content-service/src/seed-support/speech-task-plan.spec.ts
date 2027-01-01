import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planSpeechTasks, type SpeechTaskSeed } from '../../prisma/speech-task-plan.js';

// Plan 103, step 3: the seed refuses before it writes.

const { tasks } = JSON.parse(
  readFileSync(join(__dirname, '../../prisma/data/speech-tasks.json'), 'utf-8'),
) as { tasks: SpeechTaskSeed[] };

const task = (over: Partial<SpeechTaskSeed> = {}): SpeechTaskSeed => ({ ...tasks[0], ...over });

describe('planSpeechTasks', () => {
  it('accepts the exported map', () => {
    expect(planSpeechTasks(tasks, [])).toHaveLength(tasks.length);
  });

  it('refuses a key that left the data', () => {
    expect(() => planSpeechTasks(tasks, ['kontakt.gone'])).toThrow('kontakt.gone');
  });

  it('refuses a repeated key and position', () => {
    expect(() => planSpeechTasks([task(), task()], [])).toThrow(/key repeated[\s\S]*position/);
  });

  it('refuses a school’s own prefix, a foreign line and a missing title', () => {
    expect(() => planSpeechTasks([task({ key: 'egen.x', line: 'egen' })], [])).toThrow('not a task key');
    expect(() => planSpeechTasks([task({ line: 'be' })], [])).toThrow('line is not');
    expect(() => planSpeechTasks([task({ titles: { en: 'x' } })], [])).toThrow('no uk title');
  });
});
