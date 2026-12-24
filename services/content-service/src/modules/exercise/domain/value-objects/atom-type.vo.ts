/** Which table an atom id points into — plan 63 §2 D; `sound` since plan 86, step 8.2. */
export enum AtomType {
  VOCABULARY_ITEM = 'vocabulary_item',
  GRAMMAR_RULE_ATOM = 'grammar_rule_atom',
  SOUND = 'sound',
  /** `can_do_descriptors.key` (plan 103): what the learner does with words. Never a card. */
  SPEECH_TASK = 'speech_task',
}

/**
 * What a piece of work proves about the atom it names.
 *
 * `FOCUS` is what the item tests. `CONTEXT` is what the learner had to know to get there and
 * was not examined on — the word inside a gap that is testing an ending. One item can name
 * both, which is how a mixed exercise stays honest instead of being forced to call itself
 * lexical or grammatical.
 */
export enum TargetRole {
  FOCUS = 'focus',
  CONTEXT = 'context',
}

export const ATOM_TYPES: readonly AtomType[] = [
  AtomType.VOCABULARY_ITEM,
  AtomType.GRAMMAR_RULE_ATOM,
  AtomType.SOUND,
  AtomType.SPEECH_TASK,
];

/**
 * `<language>:<family>` — the id of a `sound` atom (`nb:kj`), as ai-service names it. Words
 * and grammar atoms are uuids (of any version: seeded content is uuidv5).
 */
export const SOUND_ATOM_ID = /^[a-z]{2,3}:[a-z_]{1,32}$/;

/** `forstaa.bekrefte`, or a school's own `egen.<name>`. */
export const SPEECH_TASK_ID = /^[a-z]+\.[a-z0-9-]+$/;

export const SPEECH_TASK_ID_MAX = 80;

/** At most this many speech tasks on one item or on the whole exercise (plan 103, §4а). */
export const SPEECH_TASKS_PER_ITEM = 2;

/** What "done" and "half done" look like for one task in one exercise (plan 103, OQ-213). */
export interface SpeechCriteria {
  yes: string;
  partly: string;
}

export const TARGET_ROLES: readonly TargetRole[] = [TargetRole.FOCUS, TargetRole.CONTEXT];
