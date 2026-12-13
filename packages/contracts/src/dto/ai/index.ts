/**
 * What an AI check tells the learner about their work (plan 84 §2). One shape for every
 * template and every agent, so plans 85 (errors → rule atoms → SRS) and 86 (pronunciation)
 * fill fields of it rather than change it.
 */

/** What a remark is about. */
export type AiFeedbackKind = 'grammar' | 'lexis' | 'spelling' | 'pronunciation' | 'fluency' | 'content';

export type AiFeedbackSeverity = 'minor' | 'major';

/** Kinds of atom a remark can point at (plan 63 addressing). */
export type AiFeedbackAtomType = 'grammar_rule_atom' | 'vocabulary_item' | 'sound';

export interface AiFeedbackAtomRef {
  atomType: AiFeedbackAtomType;
  atomId: string;
  /**
   * Rehearsal remarks only (plan 85, step 7): where the learner stands with the rule, so the
   * client can say «pulled closer» (`in_queue`) or offer «add» (`covered`) without a second
   * read. A teacher's draft carries none of the three.
   */
  status?: 'in_queue' | 'covered';
  /** The rule, in the school's explanation language where an explanation has one. */
  ruleTitle?: string;
  /** The point inside the rule, as the author wrote it. */
  title?: string;
}

/**
 * Where in the learner's answer a remark points. Every field is optional: a text remark
 * carries a `span`, a voice remark a `wordIndex` within a `passageIndex`, a remark on the
 * whole answer none of them.
 */
export interface AiFeedbackTarget {
  /** Character offsets into the answer, end exclusive. */
  span?: [number, number];
  /** Index into `AiFeedback.words`. */
  wordIndex?: number;
  /** Which passage / item of the exercise the remark is about. */
  passageIndex?: number;
}

export interface AiFeedbackItem {
  kind: AiFeedbackKind;
  target: AiFeedbackTarget;
  /** The learner's fragment, verbatim. */
  original?: string;
  suggestion?: string;
  /** In the school's explanation language. */
  explanation: string;
  /** The rule or word the mistake is about. Always null until plan 85 fills it. */
  atomRef: AiFeedbackAtomRef | null;
  severity: AiFeedbackSeverity;
}

/** One sound of a word, as the provider scored and timed it (plan 88, step 5; plan 95, step 3). */
export interface AiFeedbackPhoneme {
  /** IPA of the sound; empty where the word's readings differ in it — timed and scored, not named. */
  symbol: string;
  /** 0–100. */
  accuracy?: number;
  /**
   * Where the sound is in the recording, ms from its start — the same clock as the word's
   * `startMs` (plan 95, step 3: the trainer marks sounds on the learner's wave). Absent from
   * older answers.
   */
  startMs?: number;
  durationMs?: number;
  /** The syllable of the word the sound is in, 0-based (plan 91, Ф4 / F3b). Absent from older answers. */
  syllable?: number;
  /** The sound's card (`nb:kj`) when the sound is named and of a family. */
  atomRef?: string;
}

/** One word of a spoken answer, in the order heard. */
export interface AiFeedbackWord {
  text: string;
  /** Which passage of the exercise the word was read in, 0-based. */
  passageIndex?: number;
  /** 0–100; absent when the provider gives no pronunciation scores. */
  accuracy?: number;
  startMs?: number;
  endMs?: number;
  phonemes?: AiFeedbackPhoneme[];
}

export interface AiFeedback {
  /**
   * In the school's explanation language. Empty for a voice answer until plan 86, where a
   * model explains what the speech model measured.
   */
  summary: string;
  items: AiFeedbackItem[];
  /** Voice answers only. */
  words?: AiFeedbackWord[];
}
