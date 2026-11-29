import {
  authoredItems as ecAuthoredItems,
  fromPersisted as ecFromPersisted,
  hardSpans,
  TEMPLATE_CODE as ERROR_CORRECTION,
  variants as ecVariants,
} from '@ssz/shared-kernel/error-correction';
import type { SpanType } from '@ssz/shared-kernel/error-correction';
import {
  fromPersisted as trFromPersisted,
  isTranslateCode,
  runItems,
  variants as trVariants,
} from '@ssz/shared-kernel/translate';
import type { TranslateType } from '@ssz/shared-kernel/translate';
import {
  fromPersisted as wtFromPersisted,
  TEMPLATE_CODE as WRITING_TASK,
} from '@ssz/shared-kernel/writing-task';
import {
  fromPersisted as raFromPersisted,
  TEMPLATE_CODE as READ_ALOUD,
} from '@ssz/shared-kernel/read-aloud';
import type { Mode as ReadAloudMode } from '@ssz/shared-kernel/read-aloud';
import {
  fromPersisted as saFromPersisted,
  isShortAnswerDocument,
  TEMPLATE_CODE as SHORT_ANSWER,
  usableElements,
} from '@ssz/shared-kernel/short-answer';
import type { AttemptStatus } from '../../domain/entities/attempt.entity.js';

// The answer key a learner may read once their free-form work is closed (plan 91, step 1a.3a).
//
// Six templates need a person to judge them, and every one of them has an author's answer —
// a model text, a corrected sentence, a translation, a question's model answer. Their
// settings say when the learner may see it (`showModel` / `showRefs`), and until this file
// nothing honoured them: the student projection takes the key away at the start, and no
// route ever handed it back, not even after a teacher's verdict. A learner without a school
// was worse off — their work closes as `NO_REVIEWER`, and the honest end of such an
// exercise is the learner comparing their answer with the author's and rating it
// themselves (1a.3c). Without the key there is nothing to compare against.
//
// The rule, one for all six:
//
// - `afterGraded` opens on a verdict — `SCORED`, whoever gave it (the machine, a teacher, a
//   model) — **or** on `NO_REVIEWER`, where nobody will give one and the learner's own rating
//   is the end of it.
// - `afterSubmit` (translate, error_correction) and `onClose` / `always` (short_answer, whose
//   questions close as they are answered) open as soon as the work is handed in: routed to a
//   reviewer as well.
// - `never` — no key, whatever happened.
// - Never while the work is still being done or was sent back to be redone (`RETURNED`): a key
//   beside a rewrite turns it into copying.
//
// What travels is an allowlist per template: what the author wrote *for the learner*. The
// teacher's notes (`teacherNote`, the listening `note` of a read_aloud prompt, focus words),
// the AI pre-check's keywords and the rubric lines the author hid from learners stay behind.

/** A rubric line as the learner reads it beside the key: what it judges and its four levels. */
export interface LearnerKeyCriterion {
  id: string;
  name: string;
  desc: string;
  weight: 1 | 2;
  levels: [string, string, string, string];
}

export interface WritingTaskKey {
  templateCode: 'writing_task';
  /** The author's example answer; null under `showModel: 'never'` or when none was written. */
  model: string | null;
  /** The must-cover points, as the checklist showed them. */
  points: { id: string; text: string; required: boolean }[];
  /** Null under `showRubric: 'never'`. */
  rubric: LearnerKeyCriterion[] | null;
}

export interface ErrorCorrectionKey {
  templateCode: 'error_correction';
  items: {
    id: string;
    /** The sentence as the learner met it. */
    wrong: string;
    /** The first accepted correction. */
    corrected: string;
    /** Other accepted corrections, at most `MAX_ALTERNATIVES`. */
    alternatives: string[];
    /** Each mistake: the faulty words, the fix, its kind and the author's note on it. */
    fixes: { wrong: string; fix: string; type: SpanType; note: string }[];
  }[];
}

export interface TranslateKey {
  templateCode: TranslateType;
  items: {
    id: string;
    source: string;
    /** The first accepted translation. */
    target: string;
    /** Other accepted translations, at most `MAX_ALTERNATIVES`. */
    alternatives: string[];
    /** Why the key reads the way it does; null when the author wrote nothing. */
    why: string | null;
  }[];
}

export interface ReadAloudKey {
  templateCode: 'read_aloud';
  mode: ReadAloudMode;
  /**
   * Per prompt: `read` — the passage (the example is the text itself; the clip, when the
   * exercise has one, the runner already plays). `monologue` / `dialogue` carry nothing here
   * until a prompt has a learner-facing example answer (step 1a.3b); the `note` beside it is
   * the teacher's and never travels.
   */
  prompts: { id: string; label: string; text?: string; model?: string }[];
  /** The rubric lines the author lets learners see; null under `showRubric: 'never'`. */
  rubric: LearnerKeyCriterion[] | null;
}

export interface ShortAnswerKey {
  templateCode: 'short_answer';
  questions: { id: string; prompt: string; model: string; why: string }[];
}

export type LearnerKey =
  | WritingTaskKey
  | ErrorCorrectionKey
  | TranslateKey
  | ReadAloudKey
  | ShortAnswerKey;

/** Enough to show that a sentence has several right answers; the full expansion can run to 64. */
export const MAX_ALTERNATIVES = 5;

/** Whether this template is one of the six whose key this file hands out. */
export function hasLearnerKey(templateCode: string): boolean {
  return (
    templateCode === WRITING_TASK ||
    templateCode === ERROR_CORRECTION ||
    isTranslateCode(templateCode) ||
    templateCode === READ_ALOUD ||
    templateCode === SHORT_ANSWER
  );
}

/** A verdict was delivered, or nobody will deliver one: what `afterGraded` waits for. */
const GRADED_STATUSES: readonly AttemptStatus[] = ['SCORED', 'NO_REVIEWER'];
/** Handed in and not sent back: what `afterSubmit` / `onClose` wait for. */
const SUBMITTED_STATUSES: readonly AttemptStatus[] = ['ROUTED_FOR_REVIEW', 'SCORED', 'NO_REVIEWER'];

type RevealPolicy = 'graded' | 'submitted' | 'never';

/**
 * Whether the attempt is in a state where *some* policy could open the key — checked before
 * the exercise is fetched, so reading an open attempt costs no call to content-service.
 */
export function keyMayBeOwed(templateCode: string, status: AttemptStatus): boolean {
  return hasLearnerKey(templateCode) && SUBMITTED_STATUSES.includes(status);
}

function opens(policy: RevealPolicy, status: AttemptStatus): boolean {
  if (policy === 'graded') return GRADED_STATUSES.includes(status);
  if (policy === 'submitted') return SUBMITTED_STATUSES.includes(status);
  return false;
}

/**
 * The key this learner may read now, or null.
 *
 * `content` / `expectedAnswers` are the exercise's two columns as content-service returns
 * them in PRACTICE mode. Pure and total: a document of an unexpected shape yields what can be
 * read off it, and an exercise with nothing to show yields null rather than an empty shell.
 */
export function learnerKeyOf(input: {
  templateCode: string;
  status: AttemptStatus;
  content: unknown;
  expectedAnswers: unknown;
}): LearnerKey | null {
  const { templateCode, status, content, expectedAnswers } = input;
  if (!keyMayBeOwed(templateCode, status)) return null;

  if (templateCode === WRITING_TASK) return writingTaskKey(status, content, expectedAnswers);
  if (templateCode === ERROR_CORRECTION) return errorCorrectionKey(status, content, expectedAnswers);
  if (isTranslateCode(templateCode)) return translateKey(templateCode, status, content, expectedAnswers);
  if (templateCode === READ_ALOUD) return readAloudKey(status, content, expectedAnswers);
  if (templateCode === SHORT_ANSWER) return shortAnswerKey(status, content, expectedAnswers);
  return null;
}

const ENVELOPE = { id: '', moduleId: '', title: '', updatedAt: '' };

function writingTaskKey(status: AttemptStatus, content: unknown, expectedAnswers: unknown): WritingTaskKey | null {
  const task = wtFromPersisted(ENVELOPE, content, expectedAnswers);
  const s = task.settings;

  const modelShown = s.showModel === 'afterGraded' && opens('graded', status);
  const model = modelShown && task.model.trim() !== '' ? task.model : null;
  const rubric =
    s.showRubric !== 'never' && opens('graded', status)
      ? task.rubric.map((c) => ({
          id: c.id,
          name: c.name,
          desc: c.desc,
          weight: c.weight,
          levels: [...c.levels] as [string, string, string, string],
        }))
      : null;

  // The points were on screen all along; on their own they are no key.
  if (model === null && rubric === null) return null;

  return {
    templateCode: 'writing_task',
    model,
    points: task.points
      .filter((p) => p.text.trim() !== '')
      .map((p) => ({ id: p.id, text: p.text, required: p.required })),
    rubric,
  };
}

function errorCorrectionKey(
  status: AttemptStatus,
  content: unknown,
  expectedAnswers: unknown,
): ErrorCorrectionKey | null {
  const doc = ecFromPersisted({ ...ENVELOPE, instructions: '' }, content, expectedAnswers);
  if (!opens(refsPolicy(doc.flow.showRefs), status)) return null;

  const items = ecAuthoredItems(doc)
    .map((item) => {
      const [corrected, ...rest] = distinct(ecVariants(item));
      if (corrected === undefined) return null;
      return {
        id: item.id,
        wrong: item.wrong,
        corrected,
        alternatives: rest.slice(0, MAX_ALTERNATIVES),
        fixes: hardSpans(item, doc.check).map((span) => ({
          wrong: span.wrong,
          fix: span.fix,
          type: span.type,
          note: span.note,
        })),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return items.length === 0 ? null : { templateCode: 'error_correction', items };
}

function translateKey(
  code: TranslateType,
  status: AttemptStatus,
  content: unknown,
  expectedAnswers: unknown,
): TranslateKey | null {
  const doc = trFromPersisted({ ...ENVELOPE, instructions: '' }, code, content, expectedAnswers);
  if (!opens(refsPolicy(doc.flow.showRefs), status)) return null;

  const items = runItems(doc)
    .map((item) => {
      const [target, ...rest] = distinct(trVariants(item));
      if (target === undefined) return null;
      const why = item.explanation?.trim() ?? '';
      return {
        id: item.id,
        source: item.source,
        target,
        alternatives: rest.slice(0, MAX_ALTERNATIVES),
        why: why === '' ? null : why,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return items.length === 0 ? null : { templateCode: code, items };
}

function readAloudKey(status: AttemptStatus, content: unknown, expectedAnswers: unknown): ReadAloudKey | null {
  const ex = raFromPersisted(content, expectedAnswers);
  if (!opens('graded', status)) return null;

  const modelShown = ex.settings.showModel === 'afterGraded';
  const prompts = ex.prompts.map((p) => {
    const out: ReadAloudKey['prompts'][number] = { id: p.id, label: p.label };
    if (modelShown && ex.mode === 'read' && p.text.trim() !== '') out.text = p.text;
    const model = modelOf(p);
    if (modelShown && ex.mode !== 'read' && model !== '') out.model = model;
    return out;
  });
  const rubric =
    ex.settings.showRubric !== 'never'
      ? ex.rubric
          .filter((c) => c.studentVisible)
          .map((c) => ({
            id: c.id,
            name: c.name,
            desc: c.desc,
            weight: c.weight,
            levels: [...c.levels] as [string, string, string, string],
          }))
      : null;

  const anyModel = prompts.some((p) => p.text !== undefined || p.model !== undefined);
  if (!anyModel && (rubric === null || rubric.length === 0)) return null;

  return { templateCode: 'read_aloud', mode: ex.mode, prompts, rubric };
}

/** A prompt's learner-facing example answer — the field step 1a.3b adds; absent before it. */
function modelOf(prompt: object): string {
  const model = (prompt as { model?: unknown }).model;
  return typeof model === 'string' ? model.trim() : '';
}

function shortAnswerKey(status: AttemptStatus, content: unknown, expectedAnswers: unknown): ShortAnswerKey | null {
  // The old one-question form has no model answer of its own to show (plan 51 §8 Q1).
  if (!isShortAnswerDocument(content)) return null;
  const doc = saFromPersisted(content, expectedAnswers);
  if (doc.settings.showModel === 'never' || !opens('submitted', status)) return null;

  const questions = doc.questions
    .filter((q) => usableElements(q).length > 0 && q.model.trim() !== '')
    .map((q) => ({ id: q.id, prompt: q.prompt, model: q.model, why: q.why }));

  return questions.length === 0 ? null : { templateCode: 'short_answer', questions };
}

function refsPolicy(showRefs: 'afterGraded' | 'afterSubmit' | 'never'): RevealPolicy {
  if (showRefs === 'afterSubmit') return 'submitted';
  if (showRefs === 'afterGraded') return 'graded';
  return 'never';
}

/** Accepted sentences once each — `ref` and an alternative can expand to the same one. */
const distinct = (sentences: string[]): string[] => [...new Set(sentences)];
