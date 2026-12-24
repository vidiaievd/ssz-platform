import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { takesSpeechTasks } from '../modules/exercise/domain/services/takes-speech-tasks.js';
import { planSpeechTargets, type SpeechTaskDef } from '../../prisma/speech-task-targets.js';

interface Exercise {
  key: string;
  template: string;
  content: { mode?: string; prompts?: { id: string }[]; rubric?: { id: string }[] };
  speechTasks?: SpeechTaskDef[];
}

const exercises = Object.values(
  JSON.parse(
    readFileSync(join(__dirname, '../../prisma/data/norsk-it/exercises.json'), 'utf-8'),
  ) as Record<string, Exercise[]>,
).flat();
const marked = exercises.filter((exercise) => exercise.speechTasks);

describe('Norsk IT speech tasks (plan 104, §6)', () => {
  it('says what done and half done look like, or the AI could not mark the task', () => {
    expect(marked.length).toBeGreaterThan(0);
    for (const exercise of marked) {
      const keys = new Set(exercise.speechTasks!.map(({ task }) => task));
      const bare = planSpeechTargets(exercise, keys).filter(({ criteria }) => criteria === null);
      expect({ key: exercise.key, bare }).toEqual({ key: exercise.key, bare: [] });
    }
  });

  it('names the prompt of a speaking task: each one is recorded and marked by itself', () => {
    for (const { key, content, speechTasks } of marked) {
      const prompts = content.prompts?.map(({ id }) => id) ?? [undefined];
      for (const { item } of speechTasks!)
        expect({ key, prompts }).toMatchObject({ prompts: expect.arrayContaining([item]) });
    }
  });

  it('gives free speech a criterion that shows in the words beside the content', () => {
    const speech = exercises.filter(
      ({ template, content }) => template === 'read_aloud' && takesSpeechTasks(template, content),
    );
    for (const { key, content } of speech) {
      const audible = content
        .rubric!.map(({ id }) => id)
        .filter((id) => !['pron', 'flow'].includes(id));
      expect({ key, enough: audible.length >= 2 }).toEqual({ key, enough: true });
    }
  });
});
