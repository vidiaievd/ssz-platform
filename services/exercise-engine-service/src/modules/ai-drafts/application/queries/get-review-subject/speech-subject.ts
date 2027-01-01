import {
  fromPersisted,
  isByEar,
  machineCanReviewSpeech,
  planOf,
  readSubmission,
} from '@ssz/shared-kernel/read-aloud';
import type { RubricSnapshot, SnapshotCriterion } from '@ssz/shared-kernel/writing-task';
import type { AttemptSpeechTask } from '../../../../attempts/domain/speech-task.js';

/** One prompt the learner answered in their own words. */
export interface SpeechSubjectPrompt {
  /** The prompt id — what the review's rows are keyed by. */
  itemId: string;
  label: string;
  /** `dialogue`: who is talking, where, and what is wanted. Empty otherwise. */
  situation: string;
  /** `dialogue`: the line the learner answers. Empty otherwise. */
  partner: string;
  /** `monologue`: the plan beside the microphone. Empty otherwise. */
  plan: Array<{ text: string; required: boolean }>;
  /** `monologue`: the picture's caption, the only part of it a model can read. */
  imageCaption: string;
  /**
   * The author's example answer. Not a key (plan 104, §7 rule 3): an answer in other words with
   * the same meaning is as good.
   */
  example: string;
  /** The author's note to the teacher: what else to accept, what to listen for. */
  teacherNote: string;
  /** The chosen take, by media id. ai-service fetches its `speech` variant itself. */
  assetId: string;
  /** The recording's length as the learner's client reported it; media measures it again. */
  seconds: number;
}

/** A speech task the review marks, with how «done» and «half done» look here. */
export interface SpeechSubjectTask {
  /** The prompt it belongs to; null — the work as a whole. */
  itemKey: string | null;
  taskKey: string;
  yes: string;
  partly: string;
}

/** What ai-service reviews a live answer — a `monologue` or a `dialogue` — from (plan 104, К1). */
export interface SpeechSubject {
  template: 'read_aloud';
  mode: 'monologue' | 'dialogue';
  /** The language learnt, as the attempt records it (`nb`) — the recognizers' language. */
  targetLanguage: string;
  instruction: string;
  ai: { on: boolean };
  /** The prompts recorded in this try, in the exercise's order. */
  prompts: SpeechSubjectPrompt[];
  /**
   * The criteria a transcript shows, frozen at hand-in. Pronunciation and fluency are not among
   * them: the model never hears the sound (Р8). Empty when the rubric has none — the review then
   * carries remarks and no marks.
   */
  criteria: SnapshotCriterion[];
  /** Only the tasks with criteria (Р13), of the prompts recorded here and of the whole work. */
  tasks: SpeechSubjectTask[];
  /** Prompts passed in an earlier try and carried into this one — not reviewed again. */
  carriedItemIds: string[];
}

/** The tasks a model can mark: those whose author said what «done» and «half done» look like (Р13). */
export function tasksToMark(tasks: readonly AttemptSpeechTask[]): SpeechSubjectTask[] {
  return tasks.flatMap(({ itemKey, taskKey, criteria }) =>
    criteria === null ? [] : [{ itemKey, taskKey, ...criteria }],
  );
}

/** The live answers beside what they answer; null for reading aloud, which has its own check. */
export function speechSubject(
  exercise: { content: unknown; expectedAnswers: unknown },
  attempt: {
    submittedAnswer: unknown;
    targetLanguage: string;
    rubricSnapshot: RubricSnapshot | null;
    speechTasks: readonly AttemptSpeechTask[];
  },
): SpeechSubject | null {
  const document = fromPersisted(exercise.content, exercise.expectedAnswers);
  const { mode } = document;
  if (mode === 'read') return null;

  const recordings = new Map((readSubmission(attempt.submittedAnswer)?.recordings ?? []).map((r) => [r.itemId, r]));
  const prompts: SpeechSubjectPrompt[] = [];
  const carriedItemIds: string[] = [];
  for (const prompt of document.prompts) {
    const recording = recordings.get(prompt.id);
    if (!recording) continue;
    if (recording.carried) {
      carriedItemIds.push(prompt.id);
      continue;
    }
    prompts.push({
      itemId: prompt.id,
      label: prompt.label,
      situation: mode === 'dialogue' ? prompt.turn.situation : '',
      partner: mode === 'dialogue' ? prompt.turn.partner : '',
      plan: mode === 'monologue' ? planOf(prompt).map(({ text, required }) => ({ text, required })) : [],
      imageCaption: mode === 'monologue' ? prompt.image.caption : '',
      example: prompt.model,
      teacherNote: prompt.note,
      assetId: recording.assetId,
      seconds: recording.seconds,
    });
  }

  const recorded = new Set(prompts.map((p) => p.itemId));
  return {
    template: 'read_aloud',
    mode,
    targetLanguage: attempt.targetLanguage,
    instruction: document.instruction,
    ai: { on: machineCanReviewSpeech(document) && prompts.length > 0 },
    prompts,
    criteria: (attempt.rubricSnapshot?.criteria ?? [])
      .filter((c) => !isByEar(c))
      .map(({ id, name, desc, weight, levels }) => ({ id, name, desc, weight, levels })),
    tasks: tasksToMark(attempt.speechTasks).filter(({ itemKey }) => itemKey === null || recorded.has(itemKey)),
    carriedItemIds,
  };
}
