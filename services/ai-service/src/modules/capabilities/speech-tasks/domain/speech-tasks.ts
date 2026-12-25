import type { GatewayRequest } from '../../../gateway/application/model-router.js';

/**
 * Speech tasks (plan 103, plan 104): what the learner was to do with words — ask for advice, confirm
 * an agreement — marked «done / half done / not done» apart from the points. One set of rules for a
 * live answer (`speech_review`) and a written work (`review_direct`, for an advisory review).
 */

/** A speech task to mark, with how «done» and «half done» look here. */
export interface SpeechSubjectTask {
  /** The prompt or sentence it belongs to; null — the work as a whole. */
  itemKey: string | null;
  taskKey: string;
  yes: string;
  partly: string;
}

export type SpeechTaskResult = 'yes' | 'partly' | 'no';

/** One task's mark as the engine takes it (`speechMarks` of `PUT …/ai-advisory`). */
export interface SpeechTaskMark {
  itemKey: string | null;
  taskKey: string;
  result: SpeechTaskResult;
  reason: string;
}

/** The `tasks` property of an answer: one entry per task, in the order asked. */
export type RawTaskMarks = Record<string, { reason: string; result: SpeechTaskResult }>;

const taskKeyOf = (n: number): string => `task_${n}`;

/** What the system prompt says about the tasks. */
export function taskRules(commentLanguage: string): string[] {
  return [
    '',
    'Tasks. `tasks.task_K` says whether the learner did with words what the situation asked. Rules:',
    '- `yes` — what `done` describes is there, in whatever words. `partly` — what `halfDone` describes, and also',
    '  when a part of `done` is there and `halfDone` does not name that case. `no` — not begun.',
    '- Judge what the learner does, not how correctly: an error of language never makes a task less done.',
    '- When you hesitate between `yes` and `partly`, check `done` part by part: `yes` needs all of it.',
    `- \`reason\`: one short sentence in ${commentLanguage}, to the learner: what was done, and what was missing if`,
    '  anything. Say it in your own words; do not quote `done` or `halfDone`.',
    '- A task does not follow from the marks, nor the marks from it.',
  ];
}

/**
 * The answer's `tasks`: a required property per task, so «each exactly once» is the schema's to
 * enforce, and the reason before the result, so it is said before it is decided.
 */
export function tasksSchema(tasks: readonly SpeechSubjectTask[], learnerNote = ''): Record<string, unknown> {
  const keys = tasks.map((_, i) => taskKeyOf(i + 1));
  const mark = {
    type: 'object',
    additionalProperties: false,
    required: ['reason', 'result'],
    properties: {
      reason: {
        type: 'string',
        minLength: 1,
        description: `One short sentence to the learner: what was done, and what was missing if anything${learnerNote}`,
      },
      result: { type: 'string', enum: ['yes', 'partly', 'no'] },
    },
  };
  return { type: 'object', additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k) => [k, mark])) };
}

/** The marks by the tasks' own ids. None when the answer has no `tasks`: its prompt version asked for none. */
export function toSpeechTaskMarks(tasks: readonly SpeechSubjectTask[], raw: RawTaskMarks | undefined): SpeechTaskMark[] {
  if (raw === undefined) return [];
  return tasks.map(({ itemKey, taskKey }, i) => {
    const { result, reason } = raw[taskKeyOf(i + 1)]!;
    return { itemKey, taskKey, result, reason: reason.trim() };
  });
}

/** A mark without a reason tells the learner nothing. */
export function hasBlankReason(marks: ReadonlyArray<{ reason: string }>): boolean {
  return marks.some(({ reason }) => reason.trim() === '');
}

/** The tasks of a written work that can be marked: of the work, or of a sentence the model is shown. */
export function tasksOn(tasks: readonly SpeechSubjectTask[], sentences: ReadonlyArray<{ itemId: string }>): SpeechSubjectTask[] {
  return tasks.filter(({ itemKey }) => itemKey === null || sentences.some((s) => s.itemId === itemKey));
}

/**
 * The review of a written work with its speech tasks in it: the rules at the end of the system
 * prompt, the tasks ahead of the work in the message, `tasks` before the outcome in the answer.
 * Unchanged when there are none. `tasks` are those `tasksOn` left.
 */
export function withSpeechTasks(
  request: GatewayRequest,
  tasks: readonly SpeechSubjectTask[],
  frame: { sentences: ReadonlyArray<{ itemId: string }>; commentLanguage: string },
): GatewayRequest {
  const text = request.messages[0]?.parts[0];
  if (tasks.length === 0 || !request.responseSchema || text?.type !== 'text') return request;
  const { schema, verify } = request.responseSchema;
  const { outcome, summary, ...before } = schema['properties'] as Record<string, unknown>;
  const properties = { ...before, tasks: tasksSchema(tasks, `. In ${frame.commentLanguage}`), outcome, summary };
  const asked = tasks.map(({ itemKey, yes, partly }, i) => ({
    task: i + 1,
    ...(itemKey === null
      ? { about: 'the whole work' }
      : { sentence: frame.sentences.findIndex((s) => s.itemId === itemKey) + 1 }),
    done: yes,
    halfDone: partly,
  }));
  return {
    ...request,
    system: [request.system ?? '', ...taskRules(frame.commentLanguage)].join('\n'),
    messages: [
      {
        role: 'user',
        parts: [{ type: 'text', text: JSON.stringify({ tasks: asked, ...(JSON.parse(text.text) as object) }, null, 2) }],
      },
    ],
    responseSchema: {
      ...request.responseSchema,
      schema: { ...schema, required: Object.keys(properties), properties },
      verify: (data) =>
        verify?.(data) ?? (hasBlankReason(Object.values((data as { tasks: RawTaskMarks }).tasks)) ? 'a task mark has a blank reason' : null),
    },
  };
}
