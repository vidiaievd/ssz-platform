import {
  fromPersisted as ecFromPersisted,
  TEMPLATE_CODE as ERROR_CORRECTION_TEMPLATE,
} from '@ssz/shared-kernel/error-correction';
import { fromPersisted as trFromPersisted, isTranslateCode } from '@ssz/shared-kernel/translate';
import {
  fromPersisted as wtFromPersisted,
  TEMPLATE_CODE as WRITING_TASK_TEMPLATE,
} from '@ssz/shared-kernel/writing-task';
import {
  fromPersisted as raFromPersisted,
  TEMPLATE_CODE as READ_ALOUD_TEMPLATE,
} from '@ssz/shared-kernel/read-aloud';
import {
  fromPersisted as saFromPersisted,
  isShortAnswerDocument,
  TEMPLATE_CODE as SHORT_ANSWER_TEMPLATE,
} from '@ssz/shared-kernel/short-answer';

// A free-form exercise in a public course, judged for the learner without a school (plan 91,
// step 1a.3d).
//
// Such a learner hands work in, nobody is there to review it, and the attempt closes as
// `NO_REVIEWER`. The end of the exercise is then the author's answer beside the learner's own
// and the learner's rating of it (1a.3a, 1a.3c). An exercise whose author wrote no answer, or
// set it never to be shown, leaves that learner with no end at all: they submit and see nothing.
//
// The rule mirrors what the engine hands out on a `NO_REVIEWER` attempt
// (`exercise-engine-service/…/attempts/application/services/learner-key.ts`) — keep the two in
// step. A warning, never a blocker: a school course without an example answer is legitimate,
// its teacher marks the work, and even a public course is followed by school learners too.

export const SELF_STUDY_NO_KEY = 'SELF_STUDY_NO_KEY';

/**
 * Per-template warnings that say the same thing from the author's side; when this rule fires on
 * an exercise, the handler drops them for it, so one problem is not reported twice.
 */
export const SUPERSEDED_BY_SELF_STUDY_NO_KEY: readonly string[] = [
  'WRITINGTASK_EX_NO_MODEL',
  'READALOUD_RA_NO_LEARNER_MODEL',
];

export interface SelfStudyKeyViolation {
  ruleCode: typeof SELF_STUDY_NO_KEY;
  severity: 'warning';
  itemType: 'EXERCISE';
  itemId: string;
  detail: string;
}

/** Templates this rule reads: the six that need a person to judge them. */
export function isSelfStudyKeyTemplate(templateCode: string): boolean {
  return (
    templateCode === WRITING_TASK_TEMPLATE ||
    templateCode === ERROR_CORRECTION_TEMPLATE ||
    isTranslateCode(templateCode) ||
    templateCode === READ_ALOUD_TEMPLATE ||
    templateCode === SHORT_ANSWER_TEMPLATE
  );
}

const ENVELOPE = { id: '', moduleId: '', title: '', updatedAt: '' };
const CONSEQUENCE = 'a learner without a school is left with nothing to compare their work against';

export function selfStudyKeyViolations(
  templateCode: string,
  exercise: { id: string; content: unknown; expectedAnswers: unknown },
): SelfStudyKeyViolation[] {
  const reason = missingKeyReason(templateCode, exercise.content, exercise.expectedAnswers);
  if (reason === null) return [];
  return [
    {
      ruleCode: SELF_STUDY_NO_KEY,
      severity: 'warning',
      itemType: 'EXERCISE',
      itemId: exercise.id,
      detail: `${reason}, so ${CONSEQUENCE}`,
    },
  ];
}

/** Why the learner would get no answer to compare with, or null when they would get one. */
function missingKeyReason(
  templateCode: string,
  content: unknown,
  expectedAnswers: unknown,
): string | null {
  if (templateCode === WRITING_TASK_TEMPLATE) {
    const task = wtFromPersisted(ENVELOPE, content, expectedAnswers);
    if (task.settings.showModel === 'never') return 'The example answer is never shown';
    if (task.model.trim() === '') return 'The task has no example answer';
    return null;
  }

  if (templateCode === ERROR_CORRECTION_TEMPLATE) {
    const doc = ecFromPersisted({ ...ENVELOPE, instructions: '' }, content, expectedAnswers);
    return doc.flow.showRefs === 'never' ? 'The corrected sentences are never shown' : null;
  }

  if (isTranslateCode(templateCode)) {
    const doc = trFromPersisted({ ...ENVELOPE, instructions: '' }, templateCode, content, expectedAnswers);
    return doc.flow.showRefs === 'never' ? 'The reference translations are never shown' : null;
  }

  if (templateCode === READ_ALOUD_TEMPLATE) {
    const ex = raFromPersisted(content, expectedAnswers);
    if (ex.settings.showModel === 'never') return 'The example is never shown';
    // A passage to read is its own example; only spoken answers need one written.
    if (ex.mode === 'read') return null;
    const missing = ex.prompts.filter((p) => p.model.trim() === '').length;
    if (missing === 0) return null;
    return missing === ex.prompts.length
      ? 'No prompt has an example answer for the learner'
      : `${missing} of ${ex.prompts.length} prompts have no example answer for the learner`;
  }

  if (templateCode === SHORT_ANSWER_TEMPLATE) {
    // The old one-question form carries no model answer at all (plan 51 §8 Q1).
    if (!isShortAnswerDocument(content)) return 'The exercise is in the old form, which has no model answer';
    const doc = saFromPersisted(content, expectedAnswers);
    return doc.settings.showModel === 'never' ? 'The model answers are never shown' : null;
  }

  return null;
}
