import type { RubricCriterion } from '../../review-draft/domain/rubric-marks.js';

/** One prompt the learner answered in their own words (engine, plan 104 К1). */
export interface SpeechSubjectPrompt {
  itemId: string;
  label: string;
  /** `dialogue`: who is talking, where, and what is wanted. Empty otherwise. */
  situation: string;
  /** `dialogue`: the line the learner answers. Empty otherwise. */
  partner: string;
  /** `monologue`: the plan beside the microphone. Empty otherwise. */
  plan: Array<{ text: string; required: boolean }>;
  imageCaption: string;
  /** The author's example answer — not a key (plan 104, §7 rule 3). */
  example: string;
  /** The author's note to the teacher. */
  teacherNote: string;
  /** The recording, by media id; its `speech` variant is what the recognizers hear. */
  assetId: string;
  seconds: number;
}

/** A speech task to mark, with how «done» and «half done» look here. */
export interface SpeechSubjectTask {
  /** The prompt it belongs to; null — the work as a whole. */
  itemKey: string | null;
  taskKey: string;
  yes: string;
  partly: string;
}

/** What exercise-engine gives to review a live answer from (`ai-review-subject?capability=speech_review`). */
export interface SpeechSubject {
  template: 'read_aloud';
  mode: 'monologue' | 'dialogue';
  /** The language learnt (`nb`) — the language the recognizers hear in. */
  targetLanguage: string;
  instruction: string;
  ai: { on: boolean };
  /** The prompts recorded in this try, in the exercise's order. */
  prompts: SpeechSubjectPrompt[];
  /** The criteria a transcript shows; those judged by ear are left out by the engine (Р8). */
  criteria: RubricCriterion[];
  /** Only the tasks with criteria (Р13). */
  tasks: SpeechSubjectTask[];
  /** Passed in an earlier try and carried into this one; not reviewed again. */
  carriedItemIds: string[];
}

/** What the engine answers under `speech_review`: something to hear, or why not. */
export interface SpeechSubjectResult {
  attemptId: string;
  userId: string;
  schoolId: string | null;
  courseId: string | null;
  templateCode: string;
  /** `ADVISORY_EXISTS`, `NO_ADVISORY_REQUESTED`, `TEMPLATE_NOT_SUPPORTED`, `EXERCISE_GONE`. */
  skip: string | null;
  subject: SpeechSubject | null;
}
