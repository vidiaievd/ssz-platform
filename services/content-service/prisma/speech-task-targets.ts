// The speech tasks an exercise of course data names, checked before anything is written (plan 103,
// step 6). Pure, so the refusals are tested without a database.
import {
  SPEECH_TASKS_PER_ITEM,
  type SpeechCriteria,
} from '../src/modules/exercise/domain/value-objects/atom-type.vo.js';
import { takesSpeechTasks } from '../src/modules/exercise/domain/services/takes-speech-tasks.js';

export interface SpeechTaskDef {
  task: string;
  /** The turn of a dialogue; absent means the whole exercise. */
  item?: string;
  /** What "done" and "half done" look like. Both or neither; without them the AI puts no mark. */
  yes?: string;
  partly?: string;
}

export interface SpeechTarget {
  task: string;
  item?: string;
  criteria: SpeechCriteria | null;
}

export function planSpeechTargets(
  ex: { key: string; template: string; content: unknown; speechTasks?: SpeechTaskDef[] },
  knownKeys: ReadonlySet<string>,
): SpeechTarget[] {
  const defs = ex.speechTasks ?? [];
  if (defs.length === 0) return [];
  if (!takesSpeechTasks(ex.template, ex.content)) {
    throw new Error(`${ex.key}: a ${ex.template} of this kind cannot carry a speech task`);
  }
  const perItem = new Map<string, number>();
  return defs.map(({ task, item, yes, partly }) => {
    if (!knownKeys.has(task)) {
      throw new Error(
        `${ex.key}: speech task ${task} is not in the map. Is it seeded (prisma/seed-speech-tasks.ts)?`,
      );
    }
    const count = (perItem.get(item ?? '') ?? 0) + 1;
    if (count > SPEECH_TASKS_PER_ITEM) {
      throw new Error(`${ex.key}: more than ${SPEECH_TASKS_PER_ITEM} speech tasks on one item`);
    }
    perItem.set(item ?? '', count);
    if (Boolean(yes?.trim()) !== Boolean(partly?.trim())) {
      throw new Error(`${ex.key}: speech task ${task} has only one of yes / partly`);
    }
    return { task, item, criteria: yes && partly ? { yes, partly } : null };
  });
}
