// What a run of seed-speech-tasks.ts has to do, worked out before anything is written (plan 103,
// step 3). Pure, so the refusals are tested without a database.

export const SPEECH_TASK_LOCALES = ['en', 'nb', 'ru', 'uk'] as const;
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

/** `<line>.<slug>`; `egen.` is left to a school's own tasks. */
const TASK_KEY = /^(?!egen\.)[a-z]+\.[a-z0-9-]+$/;

export interface SpeechTaskSeed {
  key: string;
  line: string;
  level: string;
  position: number;
  spokenOnly: boolean;
  source: string;
  titles: Record<string, string>;
  phrases: Record<string, string[]>;
}

/**
 * Throws with every fault at once: a malformed or repeated key, a line that is not the key's, a
 * missing title or phrase, a text too long for its column, and a key the database has and the data
 * no longer does (marks and attempts point at keys, so a key is never removed or renamed).
 */
export function planSpeechTasks(
  tasks: readonly SpeechTaskSeed[],
  storedKeys: readonly string[],
): SpeechTaskSeed[] {
  const faults: string[] = [];
  const keys = new Set<string>();
  const positions = new Set<number>();

  for (const task of tasks) {
    const fault = (what: string) => faults.push(`${task.key}: ${what}`);
    if (!TASK_KEY.test(task.key) || task.key.length > 80) fault('not a task key');
    if (keys.has(task.key)) fault('key repeated');
    keys.add(task.key);
    if (positions.has(task.position)) fault(`position ${task.position} repeated`);
    positions.add(task.position);
    if (task.line !== task.key.split('.')[0] || task.line.length > 20) fault('line is not the key’s');
    if (!(LEVELS as readonly string[]).includes(task.level)) fault(`level ${task.level}`);
    if (!task.source || task.source.length > 80) fault('source missing or too long');
    for (const locale of SPEECH_TASK_LOCALES) {
      if (!task.titles[locale]?.trim()) fault(`no ${locale} title`);
    }
    const phrases = Object.entries(task.phrases);
    if (phrases.length === 0) fault('no phrases');
    for (const [language, list] of phrases) {
      if (list.length === 0) fault(`no ${language} phrases`);
      if (list.some((p) => !p.trim() || p.length > 200)) fault(`empty or too long ${language} phrase`);
    }
  }

  for (const key of storedKeys) {
    if (!keys.has(key)) faults.push(`${key}: in the database but not in the data`);
  }

  if (faults.length > 0) throw new Error(`Speech task map refused:\n  ${faults.join('\n  ')}`);
  return [...tasks];
}
