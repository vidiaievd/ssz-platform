import { atomRefOf, type AtomCatalog } from '../../grammar-atoms/domain/atom-catalog.js';
import type { ReviewAspect } from '../../review-draft/domain/review-aspect.js';
import type { ReviewRemark } from '../../review-draft/domain/review-remarks.js';
import type { RubricCriterion, RubricHint } from '../../review-draft/domain/rubric-marks.js';
import type { ComparedWord } from './compare-hearings.js';
import { ruleOnRemark, type RemarkRuling } from './remark-filter.js';
import type { SpeechSubject, SpeechSubjectPrompt, SpeechSubjectTask } from './speech-subject.js';

/**
 * What a remark on speech may be about. Each quotes the answer: what an answer leaves out is said
 * by its marks and its task, and how it sounded by nobody (Р8).
 */
export const SPEECH_ASPECTS = ['grammar', 'order', 'lexis', 'register'] as const satisfies readonly ReviewAspect[];

/** A prompt after both hearings, in the exercise's order. */
export interface HeardPrompt {
  prompt: SpeechSubjectPrompt;
  /** Null — nobody could make the speech out (Р4). */
  marked: string | null;
  words: ComparedWord[];
}

/** One answer the model is asked about. */
export interface SpeechAnswer {
  prompt: SpeechSubjectPrompt;
  /** The transcript with the stretches heard differently as `{first | second}`. */
  marked: string;
  words: ComparedWord[];
  /** 1-based place among the prompts recorded — what the engine numbers a remark by. */
  position: number;
}

/** Everything one call is about: only answers made out, and only tasks that can be marked on them. */
export interface SpeechReviewInput {
  mode: SpeechSubject['mode'];
  /** The language learnt: its code, and spelled out for the prompt. */
  language: string;
  targetLanguage: string;
  commentLanguage: string;
  instruction: string;
  answers: SpeechAnswer[];
  criteria: RubricCriterion[];
  tasks: SpeechSubjectTask[];
  /** Prompts of the exercise the model does not see: not made out here, or passed in an earlier try. */
  leftOut: number;
}

export type SpeechTaskResult = 'yes' | 'partly' | 'no';

/**
 * The review as the engine takes it (`PUT …/ai-advisory`, К1). `verdict` is null when no answer was
 * made out, so no model was asked: that is neither a «no» nor a zero (§7 rule 4).
 */
export interface SpeechReview {
  items: ReviewRemark[];
  summary: string | null;
  marks: null;
  verdict: { outcome: 'approved' | 'returned'; decisions: [] } | null;
  speech: {
    prompts: Array<{ itemId: string; status: 'reviewed' | 'unclear'; words: ComparedWord[]; marks: RubricHint[] }>;
    speechMarks: Array<{ itemKey: string | null; taskKey: string; result: SpeechTaskResult; reason: string }>;
  };
}

/** What became of the model's remarks — counts for the log, never the learner's words. */
export type RemarkTally = Record<RemarkRuling['kind'], number>;

export function toSpeechReviewInput(
  subject: SpeechSubject,
  heard: readonly HeardPrompt[],
  languages: { target: string; comment: string },
): SpeechReviewInput {
  const answers = heard.flatMap(({ prompt, marked, words }, i): SpeechAnswer[] =>
    marked === null ? [] : [{ prompt, marked, words, position: i + 1 }],
  );
  const madeOut = new Set(answers.map((a) => a.prompt.itemId));
  // The work as a whole can be marked only when all of it was heard.
  const whole = answers.length === heard.length && subject.carriedItemIds.length === 0;
  return {
    mode: subject.mode,
    language: subject.targetLanguage,
    targetLanguage: languages.target,
    commentLanguage: languages.comment,
    instruction: subject.instruction,
    answers,
    criteria: subject.criteria,
    tasks: subject.tasks.filter((t) => (t.itemKey === null ? whole : madeOut.has(t.itemKey))),
    leftOut: heard.length - answers.length + subject.carriedItemIds.length,
  };
}

interface RawSpeechReview {
  items: Array<{
    answer: number;
    aspect: (typeof SPEECH_ASPECTS)[number];
    fragment: string;
    comment: string;
    suggestion: string | null;
    atomId?: string | null;
  }>;
  marks?: Record<string, Record<string, { reason: string; mark: number }>>;
  tasks?: Record<string, { reason: string; result: SpeechTaskResult }>;
  outcome: 'approved' | 'returned';
  summary: string;
}

const answerKey = (n: number): string => `answer_${n}`;
const criterionKey = (n: number): string => `criterion_${n}`;
const taskKeyOf = (n: number): string => `task_${n}`;

/**
 * The answer's shape for one work. One required property per answer, criterion and task, so that
 * «each exactly once» is the schema's to enforce; the reason stands before the mark, so a model
 * writing front to back has said why before it decides. `items` keeps the name and the shape
 * `withAtomCatalog` extends. `learnerNote` ends the description of every text the learner reads.
 */
export function speechReviewSchema(input: SpeechReviewInput, learnerNote = ''): Record<string, unknown> {
  const { answers, criteria, tasks } = input;
  const properties: Record<string, unknown> = {
    items: {
      type: 'array',
      description: 'Remarks on errors; empty when there is nothing worth reporting',
      items: object({
        answer: { type: 'integer', minimum: 1, maximum: answers.length, description: 'Number of the answer the remark is about' },
        aspect: { type: 'string', enum: [...SPEECH_ASPECTS] },
        fragment: { ...TEXT, description: "Words of that answer's transcript, copied exactly, none of them from a {…} stretch" },
        comment: { ...TEXT, description: `Explanation of the error, for the learner${learnerNote}` },
        suggestion: { type: ['string', 'null'], description: 'What replaces the fragment; null when there is no single fix' },
      }),
    },
  };
  if (criteria.length > 0) {
    const marks = object(
      numbered(criteria, criterionKey, (c) =>
        object({
          reason: { ...TEXT, description: `One short sentence to the learner: what in this answer decides the level${learnerNote}` },
          mark: { type: 'integer', enum: [0, 1, 2, 3], description: `The level of "${c.name}" that fits this answer` },
        }),
      ),
    );
    properties['marks'] = object(numbered(answers, answerKey, () => marks));
  }
  if (tasks.length > 0) {
    properties['tasks'] = object(
      numbered(tasks, taskKeyOf, () =>
        object({
          reason: { ...TEXT, description: `One short sentence to the learner: what was done, and what was missing if anything${learnerNote}` },
          result: { type: 'string', enum: ['yes', 'partly', 'no'] },
        }),
      ),
    );
  }
  properties['outcome'] = {
    type: 'string',
    enum: ['approved', 'returned'],
    description: 'returned only when the learner did not attempt this task at all; approved otherwise',
  };
  properties['summary'] = { ...TEXT, description: `Two sentences to the learner on the work as a whole${learnerNote}` };
  return object(properties);
}

/** The engine's cap on one word; `other` holds a whole stretch when the second recognizer heard little of it. */
const MAX_WORD = 200;

const TEXT = { type: 'string', minLength: 1 } as const;

function object(properties: Record<string, unknown>): Record<string, unknown> {
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}

function numbered<T>(of: readonly T[], key: (n: number) => string, property: (item: T) => unknown): Record<string, unknown> {
  return Object.fromEntries(of.map((item, i) => [key(i + 1), property(item)]));
}

/**
 * What the schema cannot check and the review cannot do without: a mark says why. A remark that
 * does not hold is thrown away by itself (`toSpeechReview`) — the rest of the review is as good
 * without it, and the hearings behind it are paid for.
 */
export function verifySpeechReview(data: unknown): string | null {
  const { marks = {}, tasks = {} } = data as RawSpeechReview;
  const reasons = [...Object.values(marks).flatMap((byCriterion) => Object.values(byCriterion)), ...Object.values(tasks)];
  return reasons.some(({ reason }) => reason.trim() === '') ? 'a mark has a blank reason' : null;
}

/** The checked answer as a review: numbers resolved to ids, and only the remarks that hold. */
export function toSpeechReview(
  data: unknown,
  input: SpeechReviewInput,
  heard: readonly HeardPrompt[],
  catalog: AtomCatalog,
): { review: SpeechReview; tally: RemarkTally } {
  const raw = data as RawSpeechReview;
  const tally: RemarkTally = { kept: 0, contested: 0, not_in_answer: 0, sounds_the_same: 0, no_correction: 0 };
  const items = raw.items.flatMap((remark): ReviewRemark[] => {
    const { prompt, words, position } = input.answers[remark.answer - 1]!;
    const suggestion = remark.suggestion?.trim() || null;
    const ruling = ruleOnRemark({ fragment: remark.fragment, suggestion }, words, input.language);
    tally[ruling.kind] += 1;
    const comment = remark.comment.trim();
    if (ruling.kind !== 'kept' || comment === '') return [];
    return [
      {
        itemId: prompt.itemId,
        sentenceIndex: position,
        aspect: remark.aspect,
        fragment: ruling.fragment,
        comment,
        suggestion,
        ...(catalog.length > 0 ? { atomRef: atomRefOf(remark.atomId, remark.aspect, catalog) } : {}),
      },
    ];
  });

  const marksOf = new Map(
    input.answers.map(({ prompt }, i) => [
      prompt.itemId,
      input.criteria.map((criterion, k): RubricHint => {
        const { mark, reason } = raw.marks![answerKey(i + 1)]![criterionKey(k + 1)]!;
        return { criterionId: criterion.id, mark: mark as RubricHint['mark'], reason: reason.trim() };
      }),
    ]),
  );
  return {
    review: {
      items,
      summary: raw.summary.trim() || null,
      marks: null,
      verdict: { outcome: raw.outcome, decisions: [] },
      speech: {
        prompts: promptsOf(heard, marksOf),
        speechMarks: input.tasks.map(({ itemKey, taskKey }, i) => {
          const { result, reason } = raw.tasks![taskKeyOf(i + 1)]!;
          return { itemKey, taskKey, result, reason: reason.trim() };
        }),
      },
    },
    tally,
  };
}

/** Nothing was made out, so nobody was asked: what was heard, and no word on the work. */
export function unheardReview(heard: readonly HeardPrompt[]): SpeechReview {
  return { items: [], summary: null, marks: null, verdict: null, speech: { prompts: promptsOf(heard, new Map()), speechMarks: [] } };
}

function promptsOf(heard: readonly HeardPrompt[], marksOf: ReadonlyMap<string, RubricHint[]>): SpeechReview['speech']['prompts'] {
  return heard.map(({ prompt, marked, words }) => ({
    itemId: prompt.itemId,
    status: marked === null ? 'unclear' : 'reviewed',
    words: words.map((w) => ({ ...w, other: w.other?.slice(0, MAX_WORD) ?? null })),
    marks: marksOf.get(prompt.itemId) ?? [],
  }));
}
