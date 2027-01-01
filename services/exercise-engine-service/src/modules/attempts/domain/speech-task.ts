/**
 * What the learner is asked to do with words — ask for help, confirm an agreement (plan 103) —
 * as content-service addressed it when the attempt started. Never shown to the learner before the
 * hand-in: `criteria` is a hint to the answer.
 */
export interface AttemptSpeechTask {
  /** The piece of the exercise the task belongs to (a prompt's id); null — the work as a whole. */
  itemKey: string | null;
  /** The task's permanent key on the map: `be.raad`, `forstaa.bekrefte`, a school's `egen.…`. */
  taskKey: string;
  /**
   * How «done» and «half done» look here. Null — the author wrote neither, and a model gives the
   * task no mark (plan 104, Р13); a teacher does not need them.
   */
  criteria: { yes: string; partly: string } | null;
}

/** `yes` — done, `partly` — half done, `no` — not done. Never derived from the marks, nor they from it. */
export type SpeechTaskResult = 'yes' | 'partly' | 'no';

export const SPEECH_TASK_RESULTS: readonly SpeechTaskResult[] = ['yes', 'partly', 'no'];

/** One task's mark. The names are plan 103's (S3): the learner's speech profile reads them from here. */
export interface SpeechMark {
  itemKey: string | null;
  taskKey: string;
  result: SpeechTaskResult;
  /** One sentence to the learner: why this mark. */
  reason: string;
  /**
   * When the learner said they disagree (plan 104, К4), ISO 8601. The mark stands: what it feeds
   * is the count of how often learners dispute a model's marks.
   */
  disputedAt?: string | null;
}

/** The column, or what content-service answered: anything that is not a task is dropped. */
export function readSpeechTasks(value: unknown): AttemptSpeechTask[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): AttemptSpeechTask[] => {
    if (typeof raw !== 'object' || raw === null) return [];
    const { itemKey, taskKey, criteria } = raw as Record<string, unknown>;
    if (typeof taskKey !== 'string' || taskKey === '') return [];
    return [{ itemKey: typeof itemKey === 'string' ? itemKey : null, taskKey, criteria: readCriteria(criteria) }];
  });
}

/** Both halves or none: with one missing there is nothing to tell «half done» from the rest by. */
function readCriteria(value: unknown): AttemptSpeechTask['criteria'] {
  if (typeof value !== 'object' || value === null) return null;
  const { yes, partly } = value as Record<string, unknown>;
  if (typeof yes !== 'string' || yes.trim() === '' || typeof partly !== 'string' || partly.trim() === '') return null;
  return { yes, partly };
}
