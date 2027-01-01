import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Inject, Optional } from '@nestjs/common';
import { CLOCK, SystemClock, type IClock } from '../../../../../shared/application/ports/clock.port.js';
import { resolveClientTime } from '../../../../../shared/application/services/client-time.js';
import { randomInt } from 'node:crypto';
import {
  readContent,
  toStudentProjection,
  TEMPLATE_CODE as WORD_BANK_GAP_FILL,
} from '@ssz/shared-kernel/wordbank-gapfill';
import {
  fromPersisted as ecFromPersisted,
  toStudentProjection as ecToStudentProjection,
  TEMPLATE_CODE as ERROR_CORRECTION,
} from '@ssz/shared-kernel/error-correction';
import {
  fromPersisted as trFromPersisted,
  isTranslateCode,
  toStudentProjection as trToStudentProjection,
} from '@ssz/shared-kernel/translate';
import {
  readContent as mpReadContent,
  toStudentProjection as mpToStudentProjection,
  TEMPLATE_CODE as MATCH_PAIRS,
} from '@ssz/shared-kernel/match-pairs';
import {
  TEMPLATE_CODE as WRITING_TASK,
  toStudentProjection as wtToStudentProjection,
} from '@ssz/shared-kernel/writing-task';
import {
  isShortAnswerDocument,
  TEMPLATE_CODE as SHORT_ANSWER,
  toStudentProjection as saToStudentProjection,
} from '@ssz/shared-kernel/short-answer';
import {
  isMultipleChoiceDocument,
  TEMPLATE_CODE as MULTIPLE_CHOICE,
  toStudentProjection as mcToStudentProjection,
} from '@ssz/shared-kernel/multiple-choice';
import {
  fromPersisted as ssFromPersisted,
  isSentenceSchemaDocument,
  TEMPLATE_CODE as SENTENCE_SCHEMA,
  toStudentProjection as ssToStudentProjection,
} from '@ssz/shared-kernel/sentence-schema';
import {
  isMultipleChoiceGroupDocument,
  shuffled as mcgShuffled,
  TEMPLATE_CODE as MULTIPLE_CHOICE_GROUP,
  toStudentProjection as mcgToStudentProjection,
} from '@ssz/shared-kernel/multiple-choice-group';
import {
  shuffled as sbShuffled,
  TEMPLATE_CODE as SORT_INTO_BUCKETS,
  toStudentProjection as sbToStudentProjection,
} from '@ssz/shared-kernel/sort-into-buckets';
import {
  TEMPLATE_CODE as HIGHLIGHT_IN_TEXT,
  toStudentProjection as htToStudentProjection,
  withGradedSettings as htWithGradedSettings,
} from '@ssz/shared-kernel/highlight-in-text';
import type { QuestionState } from '@ssz/shared-kernel/highlight-in-text';
import {
  TEMPLATE_CODE as DICTATION,
  toStudentProjection as dcToStudentProjection,
  withGradedSettings as dcWithGradedSettings,
} from '@ssz/shared-kernel/dictation';
import type { SegmentState } from '@ssz/shared-kernel/dictation';
import {
  TEMPLATE_CODE as INFLECTION_TABLE,
  toStudentProjection as itToStudentProjection,
  withGradedSettings as itWithGradedSettings,
} from '@ssz/shared-kernel/inflection-table';
import {
  carriedPrompts as raCarriedPrompts,
  toStudentProjection as raToStudentProjection,
  TEMPLATE_CODE as READ_ALOUD,
} from '@ssz/shared-kernel/read-aloud';
import {
  atomsForMemory as mpAtomsForMemory,
  CONTRAST_ATOM_TYPE,
  checkDraw as mpCheckDraw,
  contrastAtoms as mpContrastAtoms,
  deal as mpDeal,
  fromPersisted as mpFromPersisted,
  readDraw as mpReadDraw,
  TEMPLATE_CODE as MINIMAL_PAIRS,
  toStudentProjection as mpsToStudentProjection,
  withGradedSettings as mpsWithGradedSettings,
} from '@ssz/shared-kernel/minimal-pairs';
import type { DealtProbe, DrawFault, MinimalPairsContent } from '@ssz/shared-kernel/minimal-pairs';
import {
  cellAtomsForMemory as infCellAtomsForMemory,
  fromPersisted as infFromPersisted,
  practicedAtomsForMemory as infPracticedAtomsForMemory,
  skillAtoms as infSkillAtoms,
  TEMPLATE_CODE as INFORMATION_TRANSFER,
  toStudentProjection as infToStudentProjection,
  withGradedSettings as infWithGradedSettings,
} from '@ssz/shared-kernel/information-transfer';
import type { InformationTransferContent } from '@ssz/shared-kernel/information-transfer';
import { informationTransferLearnerDetails } from '../../services/information-transfer-details.js';
import { carriedInto } from '../../services/read-aloud-recordings.js';
import { cspRand, drawOf, historyFor, HISTORY_SITTINGS } from '../../services/minimal-pairs-sitting.js';
import { itemStatesOf, questionStatesOf, segmentStatesOf } from '../../services/item-states.js';
import { StartAttemptCommand } from './start-attempt.command.js';
import { Attempt } from '../../../domain/entities/attempt.entity.js';
import type { DifficultyLevel } from '../../../domain/entities/attempt.entity.js';
import { readSpeechTasks } from '../../../domain/speech-task.js';
import { ATTEMPT_REPOSITORY, type IAttemptRepository } from '../../../domain/repositories/attempt.repository.js';
import {
  CONTENT_CLIENT,
  type ExerciseDefinition,
  type IContentClient,
  type PracticedAtomRef,
  ContentClientError,
} from '../../../../../shared/application/ports/content-client.port.js';
import { OpenAttemptExistsError } from '../../../domain/exceptions/attempt.errors.js';
import { EVENT_PUBLISHER, type IEventPublisher } from '../../../../../shared/application/ports/event-publisher.port.js';
import { SchoolActivityGate } from '../../services/school-activity-gate.js';
import { ReviewContextResolver } from '../../services/review-context-resolver.js';
import { attemptShuffle, seedFrom } from '../../../../../shared/application/services/multiple-choice-attempt.js';
import { withStudentAudio } from '@ssz/shared-kernel/audio';
import { Result } from '../../../../../shared/kernel/result.js';
import type { ExercisePathSnapshot } from '../../../domain/entities/attempt.entity.js';

export type StartAttemptError =
  | ContentClientError
  | { code: 'ALREADY_IN_PROGRESS'; attemptId: string }
  /** The learner may not read this exercise, so they may not work on it (plan 91, 1.8-205). */
  | { code: 'EXERCISE_NOT_ACCESSIBLE' }
  /** Whether they may could not be found out. Not a refusal: the same start may pass later. */
  | { code: 'ACCESS_UNKNOWN' }
  /**
   * `minimal_pairs`: the author allows this many sittings and the learner has handed in that
   * many already (plan 72, Q4-A). `0` sittings is unlimited and never refuses.
   */
  | { code: 'MP_SITTINGS_SPENT'; allowed: number }
  /** `minimal_pairs`: no pair has two words with audio, so there is nothing to play. */
  | { code: 'MP_EMPTY_SET' }
  /**
   * A dealt draw sent where none is taken: not `minimal_pairs`, or not PRACTICE — a graded
   * sitting is never played offline (VoxOrd offline plan, B6).
   */
  | { code: 'MP_DRAW_NOT_ACCEPTED' }
  /** A dealt draw this document could not have made (the kernel's `checkDraw`). */
  | { code: 'MP_DRAW_INVALID'; fault: DrawFault }
  /**
   * A dealt draw sent while another sitting of the exercise is open on the server — one left
   * unfinished on the web. Nothing is changed: the caller abandons that one by its id, or not.
   */
  | { code: 'MP_DRAW_CONFLICT'; attemptId: string };

/** One sentence of a `sentence_schema` set already worked on in this attempt. */
export interface ResumedRow {
  rowId: string;
  attempts: number;
  placement: Record<string, string[]>;
  solved: boolean;
  revealed: boolean;
}

/** One question of a `short_answer` set already handed in on this attempt. */
export interface ResumedAnswer {
  questionId: string;
  text: string;
  verdict: 'pass' | 'partial' | 'fail';
}

/** One question of a `multiple_choice` set already picked at on this attempt. */
export interface ResumedPick {
  questionId: string;
  /** In order; `picks[0]` is the first try, the only one that scores. */
  picks: string[];
  /** The options a 50/50 has already dimmed. */
  eliminated: string[];
  correct: boolean;
  closed: boolean;
  revealed: boolean;
}

export interface StartAttemptResult {
  attemptId: string;
  templateCode: string;
  targetLanguage: string;
  difficultyLevel: string;
  checkMode: string;
  exerciseContent: unknown;
  // null when checkMode is GRADED.
  expectedAnswers: unknown;
  answerSchema: unknown;
  checkSettings: Record<string, unknown>;
  /**
   * What has already been handed in on this attempt, in the order it was handed in.
   *
   * Empty for a fresh attempt, and empty for every template but `short_answer` — it is
   * the only one that takes answers before the attempt closes. A caller resuming a set
   * reads it to know which question it is on; the verdicts are the ones the student was
   * already shown, and the texts are their own words.
   */
  answeredQuestions: ResumedAnswer[];
  /**
   * The sentences already worked on in this attempt, for `sentence_schema` and nothing
   * else.
   *
   * A caller resuming a set reads it to put the boards back and to know which sentences
   * are closed. `revealed` in particular cannot be recovered from anywhere else: the
   * student was shown that sentence, and reopening it on a reload would let a reveal be
   * replayed as a solve.
   */
  checkedRows: ResumedRow[];
  /**
   * The questions already picked at in this attempt, for `multiple_choice` and nothing
   * else.
   *
   * A caller resuming a set reads it to know which questions are finished and which
   * options are already dimmed. `picks` in particular cannot be recovered from anywhere
   * else, and it is the score: only a first-attempt hit counts, so a reload that started
   * every question over would hand out full marks for a second try.
   */
  pickedOptions: ResumedPick[];
  /**
   * The questions already worked on in this attempt, for `highlight_in_text` and nothing else
   * (plan 67, §8 caveat 7).
   *
   * A caller resuming the exercise reads it to put the rail back and to know which questions
   * are closed and how many checks each has spent. None of it can be recovered from anywhere
   * else, and two parts of it are the record: the first check of each question is the
   * evidence, and a reload that started every question over would hand out a fresh first try.
   */
  questionStates: QuestionState[];
  /**
   * The segments already worked on in this attempt, for `dictation` and nothing else (plan
   * 68 §3.4, the same reasoning as `questionStates`).
   *
   * Per segment: checks spent, the first check (the record — its score, its verdict, and
   * the corrected line it showed), passed / revealed / closed, and the last checked text,
   * which a retry keeps and a reload puts back in the field. Nothing in it is a part of the
   * key the student was not already shown by a check.
   */
  segmentStates: SegmentState[];
  /**
   * The last check of a whole board that was scored but left open, for `inflection_table` and
   * nothing else yet (plan 69, phase 9): what each cell was, whether it was right, which are
   * frozen, how many checks are left. It is the details the check itself returned, so it holds
   * nothing the student was not already shown. `null` for a fresh attempt and every other
   * template. A runner that gets it puts the cells and the verdict back instead of an empty
   * table.
   */
  boardCheck: unknown | null;
  /**
   * Set only on an attempt handed back while the school that owns the course is not `active`
   * (plan 90, live check block 12): its draft can be read, nothing can be handed in. Absent
   * otherwise — a fresh attempt in such a school is refused before it gets here.
   */
  schoolStatus?: 'suspended' | 'closed' | 'purged';
}

/**
 * What the client may hold once the attempt starts.
 *
 * `checkMode: PRACTICE` normally means "ship the answers so the client can check
 * locally", and for eleven templates that is fine: their answers are a separate key,
 * and the content is just the question. `word_bank_gap_fill` stores each sentence
 * solved, so its content *is* the answer key — shipping it in PRACTICE would put every
 * answer in the browser at the moment the exercise opens, whatever the attempt's mode.
 *
 * `error_correction` is the second such template, for a subtler reason: its key is a
 * separate field, but the mistakes the student is hunting for are *derived* from it. A
 * browser holding the key holds the answer to "which words are wrong", which is the
 * whole exercise — so it gets counts and types instead, and never the words.
 *
 * The translate pair is the third, and the plainest of them: `expectedAnswers` there is a
 * list of accepted translations, which is the exercise typed out. The projection keeps the
 * sentence, the hint and the glosses, and drops the key, the guards (`require: ["har
 * bodd"]` hands over two words of it) and the author's explanations.
 *
 * `match_pairs` is the fifth, and stores its answers the way gap-fill does: a pair is
 * written once and whole, so `content.pairs[].right` is the answer to `left`. The
 * projection keeps the left halves as slots and the pool as anonymous items — answers
 * and distractors in the same shape, with no shared identifier between a slot and its
 * own half — and drops the pairing, the explanations and the reveal notes.
 *
 * `writing_task` is the sixth and the odd one out. Its content hides nothing — the key
 * is in its own column already — yet it is projected anyway, and the projection reaches
 * *into* the key rather than away from it. With `showRubric: 'always'` the rubric's
 * level descriptors are what the student is meant to write against, and they live in
 * `expected_answers`; with any other setting they must not arrive before the mark, and
 * neither must the example answer or the point keywords, ever. One setting decides, and
 * the kernel decides it (plan 50 §5).
 *
 * `short_answer` is the seventh, and the plainest case of all: its key is a set of
 * anchor phrases, which is the answer written in the words the student is being asked to
 * find. The projection keeps the prompt and — for `reading` only — the passage, and
 * drops the elements, the model answer and the explanation; `showModel: 'always'` is the
 * one setting that reaches back into the key, exactly as `showRubric` does above. It is
 * also the one template here with two live document shapes (plan 51 §8 Q1), so the shape
 * decides whether there is anything to project at all.
 *
 * `sentence_schema` is the eighth, and the one where the arrangement is as much of the
 * masking as the omission. Its key — the field each chunk belongs in, the fields that also
 * accept it, the rule and the per-chunk notes — is in its own column, and so is `row.text`,
 * the sentence in its correct order, which plan 52 §3.2 adds to the handoff's list. What
 * the student gets is the pieces, and they are *shuffled here*: a bank in sentence order
 * hands over the answer as surely as the key would. A document that is not a set is
 * handed on unprojected (plan 52 §8 Q7) — there is nothing in it to take away.
 *
 * `multiple_choice` is the ninth, and the one whose content column was built with nothing
 * in it to withhold: which option is right is neither a flag nor a position but a map in
 * `expected_answers`. What its projection does instead is drop the option rows the author
 * left blank and *deal the order* — and unlike every shuffle above, this one is seeded by
 * the attempt rather than by the CSPRNG, so that the order belongs to the attempt and a
 * reload does not re-deal the card the student is looking at (plan 53 §3.4, §8 Q7). The
 * order and the 50/50 are independent, incidentally: `eliminate` runs over the author's
 * own option list and is seeded by `(attempt, question, try)`, so it would survive a
 * re-deal — the reason for the per-attempt seed is what the student sees, not what the
 * judge computes. It has two live document shapes like `short_answer`, and one of them has
 * nothing to project.
 *
 * `multiple_choice_group` is the tenth, and the one that inverts the usual reason for
 * taking both columns. Nothing in its content has to be withheld — the column each
 * statement belongs in, the author's line and the quote that proves it are all in the key
 * column already. What the key column decides is which statements *exist*: a row reaches
 * the student only once it has text and a marked column, so a projection built from the
 * content alone could not tell a finished statement from a half-written one and would ship
 * both. It deals its row order from the attempt, exactly as `multiple_choice` deals its
 * options, and for the same reason; the answer columns never move.
 *
 * `sort_into_buckets` (plan 66) is the same case again: the bucket of an item is the key,
 * so only the key column can say which items are ready, and the pool is dealt from the
 * attempt while the buckets stay where the author put them.
 *
 * `inflection_table` (plan 69) once more: the form of an asked cell is the key, so only the
 * key column can say which cells are asked and what the bank holds; the rows and the bank are
 * dealt from the attempt while the columns keep the pack's order.
 *
 * `read_aloud` (plan 70 §3.2) is `writing_task`'s case again: its key is for the teacher —
 * the listening note and the focus words per prompt, which the student meets only in the
 * feedback — and the projection reaches into it for one thing, the level descriptors, under
 * `showRubric: 'always'`. Without this branch both columns went to the browser as they were.
 *
 * The masking rules are the kernel's, shared with content-service and the builders;
 * only the shuffle is local, because a shuffle cannot live in a module that must be pure.
 */
function withheldWhereNeeded(
  templateCode: string,
  exercise: { content: unknown; expectedAnswers: unknown },
  attemptId: string,
  checkMode: string,
): { exerciseContent: unknown; expectedAnswers: unknown } {
  const projected = projectByTemplate(templateCode, exercise, attemptId);

  /*
    The audio layer, on top of whatever the template did — plan 56 §3.3.

    content-service applies the same step, and applying it again here is not redundancy:
    a PRACTICE envelope arrives *unprojected* (that is the point of it — the key is
    needed to project), so this function is the last hand the document passes through
    before a learner sees it. Without this the transcript of a listening exercise would
    reach the browser on every practice attempt, having been withheld everywhere else.

    A `graded` envelope that is handed on — the one with no key — is the exception: it has
    been through this step, and the items' timecodes cannot be read off a projection a second
    time. A dictation came out with nothing to play sentence by sentence (plan 91, 1.8-199).

    A document that carries no audio comes back untouched, object identity and all.
  */
  const content = projected.exerciseContent;
  const layered =
    checkMode === 'GRADED' &&
    (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined);
  const withAudio =
    layered || typeof content !== 'object' || content === null || Array.isArray(content)
      ? projected
      : {
          ...projected,
          exerciseContent: withStudentAudio(
            content as Record<string, unknown>,
            exercise.content,
            templateCode,
          ),
        };

  /*
    The last word on the key, and the one rule that holds for every template.

    `GRADED` means the client is not trusted with the answers, and until now that was
    enforced a service away: Content Service dropped the key before the envelope left it,
    and the projections above — which exist to hide answers stored *inside* a content
    column — were the only thing this handler did about it. The templates with no
    projection (`fill_in_blank` and its like, whose key is a plain separate field) relied
    entirely on the envelope arriving without one.

    A probe arrives from the engine's own table (plan 63 phase 9), so nothing upstream
    took the key away — and for those templates it went straight to the browser. Stating
    the invariant here rather than adding a branch per template is what makes it hold for
    the next template as well as the last one: in `GRADED`, the client gets no key,
    whoever supplied the document.
  */
  if (checkMode === 'GRADED') {
    // `highlight_in_text` runs a graded attempt under its own settings — one check per
    // question, no hint, no reveal (plan 67, Q8-A) — and the runner draws its buttons from
    // the projection, so the projection has to say so. content-service projected it without
    // knowing the mode.
    // `dictation` the same way, per segment. `inflection_table` for the whole table: one
    // check, no first-letter hint, no key in the verdict (plan 69).
    const exerciseContent =
      templateCode === HIGHLIGHT_IN_TEXT
        ? htWithGradedSettings(withAudio.exerciseContent)
        : templateCode === DICTATION
          ? dcWithGradedSettings(withAudio.exerciseContent)
          : templateCode === INFLECTION_TABLE
            ? itWithGradedSettings(withAudio.exerciseContent)
            : // `minimal_pairs` (plan 72, Q6-A): one try per probe; the verdict stays.
              templateCode === MINIMAL_PAIRS
              ? mpsWithGradedSettings(withAudio.exerciseContent)
              : // `information_transfer` (plan 73 §3.7): one check of the blank, no key, and the
                // hints only if they are printed on the form from the start.
                templateCode === INFORMATION_TRANSFER
                ? infWithGradedSettings(withAudio.exerciseContent)
                : withAudio.exerciseContent;
    return { ...withAudio, exerciseContent, expectedAnswers: null };
  }
  return withAudio;
}

function projectByTemplate(
  templateCode: string,
  exercise: { content: unknown; expectedAnswers: unknown },
  attemptId: string,
): { exerciseContent: unknown; expectedAnswers: unknown } {
  if (templateCode === WORD_BANK_GAP_FILL) {
    // Already projected, and `documentToDealFrom` could not fetch the document behind it. Told
    // by its shape and not by the absent key, as the templates below do: this content column
    // holds the answers itself, so a raw one must never be handed on.
    if ('bank' in asObject(exercise.content)) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      exerciseContent: toStudentProjection(readContent(exercise.content), { shuffle: shuffled }),
      expectedAnswers: null,
    };
  }

  if (templateCode === ERROR_CORRECTION) {
    // The projection needs the key in order to take it away — it counts the spans it
    // derives from it — so the document is assembled first and masked second.
    const document = ecFromPersisted(
      { id: '', moduleId: '', title: '', instructions: '', updatedAt: '' },
      exercise.content,
      exercise.expectedAnswers,
    );
    return { exerciseContent: ecToStudentProjection(document), expectedAnswers: null };
  }

  if (isTranslateCode(templateCode)) {
    const document = trFromPersisted(
      { id: '', moduleId: '', title: '', instructions: '', updatedAt: '' },
      templateCode,
      exercise.content,
      exercise.expectedAnswers,
    );
    return { exerciseContent: trToStudentProjection(document), expectedAnswers: null };
  }

  if (templateCode === MATCH_PAIRS) {
    // Already projected — told by its shape, for `word_bank_gap_fill`'s reason above.
    if ('slots' in asObject(exercise.content)) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // Both columns, deliberately: a document still in the pre-plan-49 shape kept its
      // pairing in `expected_answers`, and reading the content alone would fall back to
      // pairing by position. Five of the seeded exercises were written with the right
      // column deliberately out of order, so that fallback is a wrong answer key rather
      // than a near miss.
      exerciseContent: mpToStudentProjection(
        mpReadContent(exercise.content, exercise.expectedAnswers),
        { shuffle: shuffled },
      ),
      expectedAnswers: null,
    };
  }

  if (templateCode === SHORT_ANSWER) {
    // A document of the old form keeps nothing secret in its content — one question and
    // its context — and its key is what PRACTICE mode has always shipped. Projecting it
    // would find no `questions` and blank the exercise.
    if (!isShortAnswerDocument(exercise.content)) {
      return { exerciseContent: exercise.content, expectedAnswers: exercise.expectedAnswers };
    }

    // As for `writing_task` below: in `graded` mode content-service has already projected
    // this and answered with no key, and a second pass has nothing left to read the model
    // answer from. With no key in hand there is nothing left to withhold either.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      exerciseContent: saToStudentProjection(exercise.content, exercise.expectedAnswers),
      expectedAnswers: null,
    };
  }

  if (templateCode === MULTIPLE_CHOICE) {
    // A document of the old form: one question, its options plain text, its key in the
    // other column — which is what PRACTICE mode has always shipped for it. Projecting it
    // would find no `questions` and blank the exercise.
    if (!isMultipleChoiceDocument(exercise.content)) {
      return { exerciseContent: exercise.content, expectedAnswers: exercise.expectedAnswers };
    }

    // A `graded` envelope content-service has already projected, reaching here only
    // because `documentToDealFrom` could not fetch the unprojected document. Handed on as
    // it stands: projecting a projection would deal the options a second time on top of an
    // order that is already arbitrary, and would still not be an order this attempt owns
    // (plan 53 §6.2). What the student loses is the per-attempt deal, not correctness —
    // the verdict and the 50/50 work in option ids.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      exerciseContent: mcToStudentProjection(exercise.content, attemptShuffle(attemptId)),
      expectedAnswers: null,
    };
  }

  if (templateCode === SENTENCE_SCHEMA) {
    // Not a set at all — a document predating the rewrite (plan 52 §8 Q7). Handed on as
    // it stands: projecting it would find no `rows` and blank the exercise, which looks
    // like an exercise with nothing in it rather than one that needs rewriting.
    if (!isSentenceSchemaDocument(exercise.content)) {
      return { exerciseContent: exercise.content, expectedAnswers: exercise.expectedAnswers };
    }

    // As for `writing_task` below: in `graded` mode content-service has already projected
    // this and answered with no key. A second pass would read a projection — whose rows
    // carry a bank rather than chunks — as a set where nothing is placed, and hand back an
    // empty board. With no key in hand there is nothing left to withhold either.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      exerciseContent: ssToStudentProjection(
        ssFromPersisted(exercise.content, exercise.expectedAnswers),
        shuffled,
      ),
      expectedAnswers: null,
    };
  }

  if (templateCode === MULTIPLE_CHOICE_GROUP) {
    // A document of the old form: `items[]` with their own options, its key in the other
    // column — which is what PRACTICE mode has always shipped for it. Projecting it would
    // find no `rows` and blank the exercise.
    if (!isMultipleChoiceGroupDocument(exercise.content)) {
      return { exerciseContent: exercise.content, expectedAnswers: exercise.expectedAnswers };
    }

    // A `graded` envelope content-service has already projected, reaching here only
    // because `documentToDealFrom` could not fetch the unprojected document. Handed on as
    // it stands: this projection needs the key column to know which statements are
    // finished, and a second pass over a projection has no key left to ask — it would
    // hand back an empty table rather than a smaller one.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // Both columns, and not for the reason `match_pairs` needs both: nothing in this
      // content column is a secret. The key column is what says whether a *row exists* —
      // a statement is shown only once the author has marked which column it belongs in —
      // so `content` alone cannot tell a finished statement from a half-written one, and a
      // call with no key returns an empty table rather than a leak (plan 54 §1, fact 2).
      //
      // The order is dealt here and seeded by the attempt, like `multiple_choice`'s and
      // for the same reason: in `graded` mode content-service deals with the CSPRNG and
      // then caches the envelope by `(exerciseId, language, mode)`, so the order would
      // belong to a Redis entry rather than to the attempt. Rows only — the columns are
      // the table's header and never move.
      exerciseContent: mcgToStudentProjection(
        exercise.content,
        exercise.expectedAnswers,
        <T,>(items: readonly T[]): T[] => mcgShuffled(items, seedFrom(attemptId)),
      ),
      expectedAnswers: null,
    };
  }

  if (templateCode === SORT_INTO_BUCKETS) {
    // A `graded` envelope content-service has already projected, reaching here only
    // because `documentToDealFrom` could not fetch the unprojected document. Handed on as
    // it stands, for the reason `multiple_choice_group` gives: the projection needs the
    // key column to know which items are ready, and a second pass over a projection
    // would hand back an empty pool rather than a smaller one.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // Both columns: the bucket of each item is the key, and only the key column can say
      // whether an item is ready — the projection asks it that and nothing else (plan 66).
      //
      // The pool is dealt here and seeded by the attempt, as `multiple_choice_group`
      // deals its rows: in `graded` mode content-service's own deal would be cached by
      // `(exerciseId, language, mode)` and belong to a Redis entry rather than to the
      // attempt. The buckets never move — the same zone in the same place is what lets a
      // student apply a rule rather than hunt for it.
      exerciseContent: sbToStudentProjection(
        exercise.content,
        exercise.expectedAnswers,
        <T,>(items: readonly T[]): T[] => sbShuffled(items, seedFrom(attemptId)),
      ),
      expectedAnswers: null,
    };
  }

  if (templateCode === INFLECTION_TABLE) {
    // A `graded` envelope content-service has already projected, reaching here only because
    // `documentToDealFrom` could not fetch the unprojected document. Handed on as it stands:
    // the projection needs the key column to know which asked cells have a key, and a second
    // pass over a projection would hand back a table with nothing asked.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // Both columns: the form of an asked cell is the key, and only the key column can say
      // whether a cell is gradable — the projection asks it that, the first letter under
      // `hintFirstLetter`, and the forms of the bank (plan 69 §3.2). No variant, no reason, no
      // dictionary link, no pass mark (IT-X2).
      //
      // The rows (under `shuffleRows`) and the bank are dealt here and seeded by the attempt,
      // as `sort_into_buckets` deals its pool (§3.3): a re-check never re-deals, and in
      // `graded` mode the deal belongs to the attempt rather than to a cached envelope. The
      // columns never move — they are the pack's order.
      exerciseContent: itToStudentProjection(
        exercise.content,
        exercise.expectedAnswers,
        <T,>(items: readonly T[]): T[] => sbShuffled(items, seedFrom(attemptId)),
      ),
      expectedAnswers: null,
    };
  }

  if (templateCode === HIGHLIGHT_IN_TEXT) {
    // A `graded` envelope content-service has already projected. Handed on as it stands:
    // the projection needs the key column to know which questions have marks, and a second
    // pass over a projection would hand back no questions rather than the same ones.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // Both columns, and nothing dealt: the passage is one text and the questions keep the
      // author's order. The key column is asked one thing per question — how many spans —
      // and the count travels only under `showCount` (AC-S10). No spans, no reasons, no
      // hints, no pass mark, no penalty (AC-S11).
      exerciseContent: htToStudentProjection(exercise.content, exercise.expectedAnswers),
      expectedAnswers: null,
    };
  }

  if (templateCode === DICTATION) {
    // A `graded` envelope content-service has already projected — handed on as it stands,
    // for `highlight_in_text`'s reason: only the key column can say which segments are ready.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // Both columns, nothing dealt: the sentences keep the clip's order. The key column is
      // asked whether each segment has a sentence and — only under `showWordCount` — how
      // many words (AC-R3). No sentence, reason, focus word, marking, language or pass mark
      // (AC-X2). The timecodes go on with the audio layer below.
      exerciseContent: dcToStudentProjection(exercise.content, exercise.expectedAnswers),
      expectedAnswers: null,
    };
  }

  if (templateCode === MINIMAL_PAIRS) {
    // A `graded` envelope content-service has already projected. Handed on as it stands: the
    // projection is read off the content alone, and a second pass over a projection would
    // find no contrast id and lose the label the student is shown.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // The content column *is* the key here — which clip is which word — so nothing of the
      // pairs leaves: no word, no clip, no asset id, no note, no pass mark (plan 72 §3.2). The
      // probes are handed out one at a time by `/items`, from the draw stored at the start.
      exerciseContent: mpsToStudentProjection(exercise.content),
      expectedAnswers: null,
    };
  }

  if (templateCode === INFORMATION_TRANSFER) {
    // A `graded` envelope content-service has already projected, reaching here only because
    // `documentToDealFrom` could not fetch the unprojected document. Handed on as it stands:
    // only the key column can say which fields are ready, and a second pass over a projection
    // would hand back a blank with no field on it.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      // Both columns, nothing dealt: the fields keep the author's order. The key column is asked
      // which fields are ready and nothing else. No wording, no reason, no pass mark, no
      // grading or memory setting, no `required`; a hint only when it is printed from the start
      // (plan 73 §3.2). The cells' timecodes go on with the audio layer below.
      exerciseContent: infToStudentProjection(exercise.content, exercise.expectedAnswers),
      expectedAnswers: null,
    };
  }

  if (templateCode === READ_ALOUD) {
    // A `graded` envelope arrives already projected by content-service and with no key —
    // projecting it again would lose the descriptors `showRubric: 'always'` needs, for
    // `writing_task`'s reason below.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      exerciseContent: raToStudentProjection(exercise.content, exercise.expectedAnswers),
      expectedAnswers: null,
    };
  }

  if (templateCode === WRITING_TASK) {
    // In `graded` mode content-service has already projected this document and answered
    // with no key at all. Projecting a projection would then drop the one thing §5 is
    // about: a second pass has no answer column left to read the level descriptors from,
    // so a task with `showRubric: 'always'` would arrive without the rubric it is meant
    // to be written against. With no key in hand there is nothing left to withhold.
    if (exercise.expectedAnswers === null || exercise.expectedAnswers === undefined) {
      return { exerciseContent: exercise.content, expectedAnswers: null };
    }

    return {
      exerciseContent: wtToStudentProjection(exercise.content, exercise.expectedAnswers),
      expectedAnswers: null,
    };
  }

  return { exerciseContent: exercise.content, expectedAnswers: exercise.expectedAnswers };
}

function asObject(value: unknown): object {
  return typeof value === 'object' && value !== null ? value : {};
}

/**
 * Fisher-Yates over a copy, seeded by the platform CSPRNG rather than Math.random.
 *
 * Unconstrained in its element type: each kernel names its own shape for a bank item — a
 * string here, `{ itemId, text }` there, `{ id, text }` in the third — and a union of them
 * all would need widening for every template that arrives next, while adding nothing this
 * function could get wrong.
 */
function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

@CommandHandler(StartAttemptCommand)
export class StartAttemptHandler implements ICommandHandler<StartAttemptCommand> {
  constructor(
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    @Inject(CONTENT_CLIENT) private readonly contentClient: IContentClient,
    private readonly reviewContext: ReviewContextResolver,
    @Inject(EVENT_PUBLISHER) private readonly publisher: IEventPublisher,
    // The server's time for an online start; a replayed one is dated by `resolveClientTime`.
    @Optional() @Inject(CLOCK) private readonly clock: IClock = new SystemClock(),
    // Plan 90, phase 5, step 7: a school that is not active takes no new work. Optional like the neighbours.
    @Optional() @Inject(SchoolActivityGate) private readonly schoolGate: SchoolActivityGate | null = null,
  ) {}

  async execute(
    command: StartAttemptCommand,
  ): Promise<Result<StartAttemptResult, StartAttemptError>> {
    try {
      return await this.start(command);
    } catch (err) {
      if (!(err instanceof OpenAttemptExistsError)) throw err;
      // Lost a race with a start for the same exercise (plan 76, 2.5): both found no open
      // attempt, the other one was saved first, and the index refused this one. Nothing was
      // published — events go out after the save — so a second pass is clean, and it finds
      // the winner and answers as for any start that meets an open attempt.
      return this.start(command);
    }
  }

  private async start(
    command: StartAttemptCommand,
  ): Promise<Result<StartAttemptResult, StartAttemptError>> {
    // A whole board is scored by its first check and so is never `IN_PROGRESS` between checks;
    // an open one is looked for first, or a reload would start over with a fresh budget.
    const board = await this.attempts.findOpenBoard(command.userId, command.exerciseId);
    const existing =
      board ?? (await this.attempts.findInProgress(command.userId, command.exerciseId));

    // A school that is not active takes no new work (plan 90, phase 5, step 7), but an attempt
    // opened before it stopped is the learner's own, and reopening it is reading it: the draft
    // must come back (block 12 of the live check found it hidden behind the refusal). The hand-in
    // and the check of that attempt stay gated; only a fresh attempt is refused here.
    if (existing === null) {
      await this.schoolGate?.assertExerciseOpen(command.exerciseId);

      // The definition below is read service to service, where nobody asks whose request it is:
      // an id was enough to work on a school's closed exercise and land in its review queue
      // (plan 91, 1.8-205). After the school gate, so that a learner of a closed school still
      // hears 409 — the phone keeps offline work on that answer and drops it on a 403. Fails
      // closed: an unknown right is no right, and a 5xx leaves offline work in the phone's queue.
      const access = await this.contentClient.canViewExercise(command.exerciseId, command.userId);
      if (access.isFail) {
        return Result.fail<StartAttemptResult, StartAttemptError>(
          access.error.statusCode === 404 ? access.error : { code: 'ACCESS_UNKNOWN' },
        );
      }
      if (!access.value) {
        return Result.fail<StartAttemptResult, StartAttemptError>({ code: 'EXERCISE_NOT_ACCESSIBLE' });
      }
    }

    // A sitting dealt on the phone (VoxOrd offline plan, B6). Only a PRACTICE `minimal_pairs`
    // takes one. An open sitting with the same draw is this replay's own start, which reached
    // the server before the reply was lost: it is resumed below like any open sitting. Any
    // other open attempt is a different sitting, and the start never abandons one by itself.
    if (command.probeDraw !== null) {
      if (command.checkMode !== 'PRACTICE') {
        return Result.fail<StartAttemptResult, StartAttemptError>({ code: 'MP_DRAW_NOT_ACCEPTED' });
      }
      if (existing && !sameDraw(existing.probeDraw, command.probeDraw)) {
        return Result.fail<StartAttemptResult, StartAttemptError>(
          existing.templateCode === MINIMAL_PAIRS
            ? { code: 'MP_DRAW_CONFLICT', attemptId: existing.id }
            : { code: 'MP_DRAW_NOT_ACCEPTED' },
        );
      }
    }

    /*
     * An open attempt that already holds answers is resumed rather than reported as a
     * conflict — the caller would otherwise abandon it and start again, which is right
     * for every template whose unfinished work only ever lived in the browser and wrong
     * for this one (plan 51 §8 Q6).
     *
     * A `short_answer` answer is handed in for good: it is graded on the server, written
     * onto the attempt, and refused a second time. Starting over would let a reload
     * re-play a question the domain says is closed, and would leave the answers already
     * in on a row nothing reads. So the attempt comes back as it stands, with what has
     * been answered on it.
     *
     * `sentence_schema` joins on the same reasoning and a sharper case (plan 52 §3.3).
     * Its sentences are not final — they may be checked as often as the student likes —
     * but one thing about them is: a sentence closed with `Vis riktig skjema` was shown
     * to the student, and it scores nothing. Starting over would erase that, and revealing
     * every sentence and then reloading would be the cheapest route to a full score.
     *
     * `multiple_choice` joins on the sharpest case of the three (plan 53 §3.3). Its
     * questions have an attempt budget, and which try a question was taken on is the
     * score — only a first-attempt hit counts. Starting over would hand a reload a fresh
     * first try at every question, which is a full score for anyone who reloads after a
     * miss. A revealed question would reopen the same way.
     *
     * `highlight_in_text` is the fourth (plan 67, §8 caveat 7), and for `multiple_choice`'s
     * reason: a question's first check is its evidence and its budget is per question, so a
     * reload that started over would replay both. Its questions are checked one per submit
     * and the attempt stays open until the last is closed; what they left behind is in the
     * attempt's own details.
     *
     * `dictation` is the fifth, on exactly those terms with a sentence for a question (plan
     * 68 §3.4) — plus the last checked text, which a retry keeps and a reload puts back.
     *
     * Only an attempt with work on it takes this path. An empty one is still a conflict,
     * so the ten other templates keep the behaviour they were built on — unless the
     * caller names it in `joinAttemptId`, which is how a caller that has already been
     * told about this attempt asks to be handed it instead of conflicted with (see the
     * command). The projection is dealt from the attempt's own id, so it is the same
     * board the attempt's opener is looking at.
     */
    if (
      existing &&
      (existing.answeredQuestions.length > 0 ||
        existing.checkedRows.length > 0 ||
        existing.pickedOptions.length > 0 ||
        // A `minimal_pairs` sitting is under way from the moment its probes are drawn (plan 72
        // §3.6): a reload is handed the same draw rather than conflicted into a new one.
        existing.probeDraw !== null ||
        itemStatesOf(existing).length > 0 ||
        board !== null ||
        existing.id === command.joinAttemptId)
    ) {
      const resumedDef = await this.contentClient.getExerciseForAttempt(
        command.exerciseId,
        command.language,
        existing.checkMode,
      );
      if (resumedDef.isFail) {
        return Result.fail<StartAttemptResult, StartAttemptError>(resumedDef.error);
      }

      const resumedSource = await this.documentToDealFrom(
        resumedDef.value,
        command.exerciseId,
        command.language,
        existing.checkMode,
      );
      const schoolStatus = (await this.schoolGate?.inactiveStatusOf(command.exerciseId)) ?? null;
      await this.followReturned(existing);

      return Result.ok<StartAttemptResult, StartAttemptError>({
        ...(schoolStatus === null ? {} : { schoolStatus }),
        attemptId: existing.id,
        templateCode: existing.templateCode,
        targetLanguage: existing.targetLanguage,
        difficultyLevel: existing.difficultyLevel,
        checkMode: existing.checkMode,
        ...withDrawnTotal(
          existing,
          await this.withCarriedPrompts(
            existing,
            withheldWhereNeeded(existing.templateCode, resumedSource, existing.id, existing.checkMode),
          ),
        ),
        answerSchema: resumedDef.value.template.answerSchema,
        checkSettings: {
          ...(resumedDef.value.template.defaultCheckSettings ?? {}),
          ...(resumedDef.value.exercise.answerCheckSettings ?? {}),
        },
        answeredQuestions: existing.answeredQuestions.map(({ questionId, text, verdict }) => ({
          questionId,
          text,
          verdict,
        })),
        checkedRows: existing.checkedRows.map(
          ({ rowId, attempts, placement, solved, revealed }) => ({
            rowId,
            attempts,
            placement,
            solved,
            revealed,
          }),
        ),
        pickedOptions: existing.pickedOptions.map(
          ({ questionId, picks, eliminated, correct, closed, revealed }) => ({
            questionId,
            picks,
            eliminated,
            correct,
            closed,
            revealed,
          }),
        ),
        questionStates: questionStatesOf(existing),
        segmentStates: segmentStatesOf(existing),
        boardCheck: board === null ? null : boardCheckOf(board),
      });
    }

    if (existing) {
      return Result.fail<StartAttemptResult, StartAttemptError>({
        code: 'ALREADY_IN_PROGRESS',
        attemptId: existing.id,
      });
    }

    const defResult = await this.contentClient.getExerciseForAttempt(
      command.exerciseId,
      command.language,
      command.checkMode,
    );
    if (defResult.isFail) {
      return Result.fail<StartAttemptResult, StartAttemptError>(defResult.error);
    }

    // Best-effort — a relation-graph hiccup must not block starting the attempt;
    // it only means this attempt won't feed the SRS fan-out on scoring.
    const atomsResult = await this.contentClient.getPracticedAtoms(command.exerciseId);
    const relationAtoms = atomsResult.isOk ? atomsResult.value : [];

    const def = defResult.value;
    const itemTargets = def.targets ?? [];

    // The union, not a replacement (plan 63 §3, phase 2). The addresses are the finer
    // truth and everything from phase 5 hangs on them, but they exist for a fraction of
    // the catalogue: dropping the relation graph here would quietly empty the fan-out
    // that plan 21 has been feeding for months, for every exercise nobody has addressed
    // yet. The old model is retired in phase 7, deliberately and after comparison.
    const merged = mergeAtoms(relationAtoms, itemTargets);

    // Moved ahead of the attempt's creation for `minimal_pairs`, which deals from it before
    // anything is saved; for every other template it is the same call it always was.
    const source = await this.documentToDealFrom(
      def,
      command.exerciseId,
      command.language,
      command.checkMode,
    );

    if (command.probeDraw !== null && def.exercise.templateCode !== MINIMAL_PAIRS) {
      return Result.fail<StartAttemptResult, StartAttemptError>({ code: 'MP_DRAW_NOT_ACCEPTED' });
    }
    const sitting =
      def.exercise.templateCode === MINIMAL_PAIRS
        ? await this.prepareSitting(
            command.userId,
            command.exerciseId,
            def.exercise.targetLanguage,
            source,
            command.probeDraw,
          )
        : null;
    if (sitting !== null && 'code' in sitting) {
      return Result.fail<StartAttemptResult, StartAttemptError>(sitting);
    }

    // What the answers of a `minimal_pairs` sitting may move is the author's memory setting,
    // snapshotted here with everything else (plan 72 §3.10, Q1-A): the words leave the
    // fan-out unless the author chose `contrast+word`, and the contrasts arrive as targets of
    // the whole exercise — learning skips a kind of atom it does not know, analytics records
    // its evidence, and the set returns to review as one exercise card.
    //
    // `information_transfer` the same way (plan 73 §3.9, Q1-A of plan 72): the blank rates a
    // skill atom, sent as a target of the whole exercise; the words of the cells survive only
    // under `skill+words` and only on `word`/`name` cells.
    const blank =
      def.exercise.templateCode === INFORMATION_TRANSFER
        ? infFromPersisted(source.content, source.expectedAnswers)
        : null;
    const blankAtoms = blank === null ? null : informationTransferAtoms(blank, merged, itemTargets);
    const practicedAtoms =
      blankAtoms !== null
        ? blankAtoms.practicedAtoms
        : sitting === null
          ? merged
          : mpAtomsForMemory(sitting.document, merged);
    const exerciseTargets: Target[] =
      blankAtoms !== null
        ? blankAtoms.targets
        : sitting === null
          ? itemTargets
          : [
              ...mpAtomsForMemory(sitting.document, itemTargets),
              ...mpContrastAtoms(sitting.document).map((atomId) => ({
                itemKey: null,
                atomType: CONTRAST_ATOM_TYPE,
                atomId,
                role: 'focus',
              })),
            ];

    const attempt = Attempt.create({
      userId: command.userId,
      exerciseId: command.exerciseId,
      assignmentId: command.assignmentId,
      enrollmentId: command.enrollmentId,
      lessonId: command.lessonId,
      templateCode: def.exercise.templateCode,
      targetLanguage: def.exercise.targetLanguage,
      difficultyLevel: def.exercise.difficultyLevel as DifficultyLevel,
      checkMode: command.checkMode,
      practicedAtoms,
      // Off the envelope fetched a few lines above, not a second call: the axes and the
      // atoms have to describe the exercise as it stood at this instant (plan 55 §3.6).
      // An envelope without them — a Content Service that predates the axes — snapshots
      // nothing rather than blocking the attempt.
      axes: {
        skills: def.axes?.skills ?? [],
        focus: def.axes?.focus ?? [],
        modality: def.axes?.modality ?? 'unknown',
      },
      // Snapshotted at the same instant as the atoms and the axes, and for the same
      // reason: an author re-anchoring this gap next month must not rewrite what this
      // attempt proved (plan 63 §2 D).
      itemTargets: exerciseTargets.map((target) => ({
        itemKey: target.itemKey,
        atomType: target.atomType,
        atomId: target.atomId,
        role: target.role === 'context' ? ('context' as const) : ('focus' as const),
        ...(target.courseAtomId ? { courseAtomId: target.courseAtomId } : {}),
      })),
      // What the learner is asked to do with words, under the criteria as they stand now
      // (plan 104): the review reads the task from here.
      speechTasks: readSpeechTasks(def.speechTasks),
      // Where the definition came from, snapshotted for the same reason as everything
      // above it and one more: the probe it came from is meant to be gone by tomorrow
      // (plan 63 phase 9).
      ephemeral: def.ephemeral === true,
      // A start replayed from the phone's offline journal is dated when the phone began it
      // (VoxOrd offline plan, B4); nothing is on the attempt yet to floor it at.
      startedAt: resolveClientTime(command.clientTime, this.clock.now(), null),
      recordedOffline: command.clientTime !== null,
    });

    attempt.snapshotReviewContext(
      await this.resolveReviewContext(command.userId, command.exerciseId),
    );

    if (sitting !== null) {
      const drawn = attempt.drawProbes(sitting.draw);
      if (drawn.isFail) throw drawn.error;
    }

    await this.attempts.save(attempt);

    for (const event of attempt.getDomainEvents()) {
      await this.publisher.publish(event.eventType, event.payload);
    }
    attempt.clearDomainEvents();

    const checkSettings: Record<string, unknown> = {
      ...(def.template.defaultCheckSettings ?? {}),
      ...(def.exercise.answerCheckSettings ?? {}),
    };

    return Result.ok<StartAttemptResult, StartAttemptError>({
      attemptId: attempt.id,
      templateCode: def.exercise.templateCode,
      targetLanguage: def.exercise.targetLanguage,
      difficultyLevel: def.exercise.difficultyLevel,
      checkMode: attempt.checkMode,
      ...withDrawnTotal(
        attempt,
        await this.withCarriedPrompts(
          attempt,
          withheldWhereNeeded(def.exercise.templateCode, source, attempt.id, attempt.checkMode),
        ),
      ),
      answerSchema: def.template.answerSchema,
      checkSettings,
      answeredQuestions: [],
      checkedRows: [],
      pickedOptions: [],
      questionStates: [],
      segmentStates: [],
      boardCheck: null,
    });
  }

  /**
   * The document `withheldWhereNeeded` deals `multiple_choice` from.
   *
   * This handler is the one place in the module that fetches the definition in the
   * attempt's own mode. `submit-answer`, `reveal-answers` and `answer-question` all ask
   * for `PRACTICE` whatever the attempt is, and say why: the server needs the real
   * document to work with, and only a projection of the result ever goes back. For eight
   * templates the difference does not show here — content-service's projection and the
   * engine's agree on what to take away.
   *
   * For `multiple_choice` it shows, because its projection does not only take away, it
   * **deals an order**. In `graded` mode that deal is made by content-service with a
   * CSPRNG and then cached by `(exerciseId, language, mode)` for the definition cache's
   * TTL, which is five minutes. So the order would belong to a Redis entry rather than to
   * the attempt: every student starting the same assignment inside that window would be
   * dealt the same one — in the mode where a shuffle exists precisely so that «I picked B»
   * means nothing — and an attempt living across the expiry would find its card re-dealt
   * under it, closed questions included (plan 53 §8 Q7).
   *
   * `multiple_choice_group` joins on exactly the same argument one template later: it
   * deals the *row* order rather than the option order, and a cached deal would give a
   * cohort the same shuffled table and re-deal it under an attempt that outlived the TTL.
   * `sort_into_buckets` and `inflection_table` join for the same reason, dealing a pool, and
   * rows and a bank.
   *
   * `minimal_pairs` (plan 72) joins for a stronger one: its probes are drawn from the pairs and
   * the clips, which *are* its content, and a projected envelope has none of them.
   *
   * `information_transfer` (plan 73 §3.9) deals nothing, and joins because the attempt has to
   * snapshot what its answers may move — the author's memory setting and the type of each
   * field — and a projected envelope carries neither.
   *
   * `word_bank_gap_fill` and `match_pairs` join because their answers are inside the content
   * column: the engine's projection needs the document, and a second pass over a projection
   * handed the student sentences with no words and no pairs at all (plan 91, 1.8-199).
   * `error_correction` joins because its mistakes are counted from the key, which a `graded`
   * envelope has not got: every sentence came out as having none.
   *
   * So for these templates, and only where the envelope has already been projected, the
   * document is fetched a second time as `PRACTICE` and dealt here, seeded by the attempt.
   * The key that arrives with it is read by the projection and does not leave: the
   * `multiple_choice` branch answers `expectedAnswers: null` on both paths. The extra
   * fetch is nearly always a cache hit, because `answer-question` fills that same entry on
   * every pick.
   *
   * A failed fetch is not an error. The already-projected envelope is still a playable
   * exercise; the attempt loses its own deal and nothing else, which is a worse card than
   * it should have rather than no card at all.
   */
  private async documentToDealFrom(
    definition: ExerciseDefinition,
    exerciseId: string,
    language: string,
    checkMode: string,
  ): Promise<ExerciseDefinition['exercise']> {
    const exercise = definition.exercise;
    if (checkMode === 'PRACTICE') return exercise;
    if (
      exercise.templateCode !== WORD_BANK_GAP_FILL &&
      exercise.templateCode !== MATCH_PAIRS &&
      exercise.templateCode !== ERROR_CORRECTION &&
      exercise.templateCode !== MULTIPLE_CHOICE &&
      exercise.templateCode !== MULTIPLE_CHOICE_GROUP &&
      exercise.templateCode !== SORT_INTO_BUCKETS &&
      exercise.templateCode !== INFLECTION_TABLE &&
      exercise.templateCode !== MINIMAL_PAIRS &&
      exercise.templateCode !== INFORMATION_TRANSFER
    ) {
      return exercise;
    }
    // The old forms travel unprojected in both modes — there is no deal to take back, and
    // their keys are what `PRACTICE` has always shipped for them.
    if (exercise.templateCode === MULTIPLE_CHOICE && !isMultipleChoiceDocument(exercise.content)) {
      return exercise;
    }
    if (
      exercise.templateCode === MULTIPLE_CHOICE_GROUP &&
      !isMultipleChoiceGroupDocument(exercise.content)
    ) {
      return exercise;
    }
    // A key in hand means this envelope was never projected, so it is already the
    // document. Only the projected one — answered with no key — needs fetching again.
    if (exercise.expectedAnswers !== null && exercise.expectedAnswers !== undefined) {
      return exercise;
    }

    const practice = await this.contentClient.getExerciseForAttempt(
      exerciseId,
      language,
      'PRACTICE',
    );
    return practice.isOk ? practice.value.exercise : exercise;
  }

  /**
   * The draw of a new `minimal_pairs` sitting, or why there is none (plan 72 §3.6, Q4-A).
   *
   * Read off the document as it stands now — the unprojected one, which `documentToDealFrom`
   * fetched for exactly this. The limit on sittings counts handed-in attempts at this exercise
   * in any mode. `weakest` reads the learner's own scored sittings of any `minimal_pairs`
   * exercise in this language and nothing else (§3.11); the other two samplings read nothing.
   * The draw is made with the CSPRNG and stored on the attempt: it is never recomputed.
   *
   * A draw the phone dealt offline (`clientDraw`) is taken instead once the kernel has checked
   * it against the document; the limit on sittings is counted all the same, and the history is
   * not read — the phone sampled from its own copy of it.
   */
  private async prepareSitting(
    userId: string,
    exerciseId: string,
    targetLanguage: string,
    source: ExerciseDefinition['exercise'],
    clientDraw: unknown,
  ): Promise<
    | { document: MinimalPairsContent; draw: DealtProbe[] }
    | { code: 'MP_SITTINGS_SPENT'; allowed: number }
    | { code: 'MP_EMPTY_SET' }
    | { code: 'MP_DRAW_INVALID'; fault: DrawFault }
  > {
    const document = mpFromPersisted(source.content, source.expectedAnswers);

    const allowed = document.scoring.attempts;
    if (allowed > 0 && (await this.attempts.countSubmitted(userId, exerciseId)) >= allowed) {
      return { code: 'MP_SITTINGS_SPENT', allowed };
    }

    if (clientDraw !== null) {
      const checked = mpCheckDraw(document, clientDraw);
      return 'fault' in checked
        ? { code: 'MP_DRAW_INVALID', fault: checked.fault }
        : { document, draw: checked.draw };
    }

    const history =
      document.set.sampling === 'weakest'
        ? historyFor(
            document,
            await this.attempts.findScoredDetails(userId, MINIMAL_PAIRS, targetLanguage, HISTORY_SITTINGS),
          )
        : undefined;

    const draw = mpDeal(document, cspRand(), history);
    if (draw.length === 0) return { code: 'MP_EMPTY_SET' };
    return { document, draw };
  }

  /**
   * A `read_aloud` try after a return, told which prompts it does not record again (plan 70,
   * phase 11b): `carried: [{ itemId, attempt }]` beside the projection, and nothing more —
   * the marks and the comment each was passed on, the student read on the return already.
   *
   * Worked out from the returned attempt the same way the submit works it out, so the runner
   * and the server agree on what is left to record. Every other template, and a first try,
   * is handed on untouched.
   */
  private async withCarriedPrompts(
    attempt: Attempt,
    projected: { exerciseContent: unknown; expectedAnswers: unknown },
  ): Promise<{ exerciseContent: unknown; expectedAnswers: unknown }> {
    if (attempt.templateCode !== READ_ALOUD || attempt.previousAttemptId === null) return projected;
    if (typeof projected.exerciseContent !== 'object' || projected.exerciseContent === null) {
      return projected;
    }

    const previous = await this.attempts.findById(attempt.previousAttemptId);
    const carried = raCarriedPrompts(carriedInto(previous, projected.exerciseContent));
    if (carried.length === 0) return projected;
    return { ...projected, exerciseContent: { ...projected.exerciseContent, carried } };
  }

  /**
   * A resumed attempt that was opened before the return it now answers is linked to it here
   * (plan 91, 1.8-142), so a `read_aloud` runner is handed the carried prompts and a check
   * rehearses the redo. Written on the row alone; the submit relinks once more in any case.
   */
  private async followReturned(attempt: Attempt): Promise<void> {
    const returned = await this.attempts.findLatestReturned(attempt.userId, attempt.exerciseId);
    if (!attempt.followReturned(returned)) return;
    await this.attempts.linkToReturned(attempt.id, attempt.previousAttemptId as string, attempt.revisionCount);
  }

  /**
   * The review context this attempt starts life with (plan 44 §44.4): where the
   * exercise sits and who the learner is to a teacher, plus — when this follows a
   * RETURNED verdict — the attempt it resubmits and which try it is.
   */
  private async resolveReviewContext(
    userId: string,
    exerciseId: string,
  ): Promise<{
    schoolId: string | null;
    containerId: string | null;
    groupId: string | null;
    exercisePath: ExercisePathSnapshot | null;
    previousAttemptId: string | null;
    revisionCount: number;
  }> {
    const context = await this.reviewContext.resolve(userId, exerciseId);
    const previous = await this.attempts.findLatestReturned(userId, exerciseId);

    return {
      ...context,
      previousAttemptId: previous?.id ?? null,
      revisionCount: previous ? previous.revisionCount + 1 : 0,
    };
  }
}

/** Whether an open attempt holds the very draw a replayed start brings (both read leniently). */
function sameDraw(stored: unknown, sent: unknown): boolean {
  const a = mpReadDraw(stored);
  return a.length > 0 && JSON.stringify(a) === JSON.stringify(mpReadDraw(sent));
}

/**
 * The last check of an open board as a reload hands it back. `inflection_table`'s details are
 * the student's already; an `information_transfer` blank's are also the report's record, so they
 * go through the same allowlist a check's reply does.
 */
function boardCheckOf(board: Attempt): unknown {
  return board.templateCode === INFORMATION_TRANSFER
    ? informationTransferLearnerDetails(board.validationDetails)
    : board.validationDetails;
}

type Target = NonNullable<ExerciseDefinition['targets']>[number];

/**
 * What an `information_transfer` attempt may move, by the author's memory setting (plan 73 §3.9).
 *
 *   * A field's own addresses: a vocabulary atom stays only under `skill+words` and only on a
 *     `word`/`name` field — a time, a price, a phone number are not words (DECISIONS §4).
 *     Anything else the author addressed, a grammar atom, is left alone.
 *   * The exercise's own addresses and the relation graph: a word stays only if a lexical field
 *     that kept it addresses it.
 *   * The skill atom — `skill:<language>:selective_listening|reading` (Q3-A) — as a target of
 *     the whole exercise, unless the setting is `none`. Until plan 63 phase 7 learning skips a
 *     kind of atom it does not know; analytics records the evidence.
 */
function informationTransferAtoms(
  blank: InformationTransferContent,
  merged: PracticedAtomRef[],
  itemTargets: Target[],
): { practicedAtoms: PracticedAtomRef[]; targets: Target[] } {
  const cellTargets = itemTargets.filter(
    (t) => t.itemKey !== null && infCellAtomsForMemory(blank, t.itemKey, [t]).length > 0,
  );
  const lexicalWords = new Set(
    cellTargets.filter((t) => t.atomType === 'vocabulary_item').map((t) => t.atomId),
  );
  const exerciseTargets = infPracticedAtomsForMemory(
    blank,
    itemTargets.filter((t) => t.itemKey === null),
    lexicalWords,
  );
  return {
    practicedAtoms: infPracticedAtomsForMemory(blank, merged, lexicalWords),
    targets: [
      ...cellTargets,
      ...exerciseTargets,
      ...infSkillAtoms(blank).map((atom) => ({ itemKey: null, ...atom, role: 'focus' })),
    ],
  };
}

/**
 * The number of probes this sitting actually plays, over the author's number in the projection.
 *
 * They differ when repeats are off and the set has fewer words than the author asked for: the
 * draw stops at the pool (plan 72 §4.1). The reader card and the runner's «i/N» have to say
 * what will happen, and the draw is what will. Every other template is handed back untouched.
 */
function withDrawnTotal(
  attempt: Attempt,
  projected: { exerciseContent: unknown; expectedAnswers: unknown },
): { exerciseContent: unknown; expectedAnswers: unknown } {
  if (attempt.templateCode !== MINIMAL_PAIRS) return projected;
  const content = projected.exerciseContent;
  if (typeof content !== 'object' || content === null || Array.isArray(content)) return projected;
  const set = (content as { set?: unknown }).set;
  if (typeof set !== 'object' || set === null) return projected;
  return {
    ...projected,
    exerciseContent: { ...content, set: { ...set, probes: drawOf(attempt).length } },
  };
}

/**
 * Atoms named by the relation graph, plus atoms named by the addresses, once each.
 *
 * Addressed exercises name the same atom in both places — the address is the finer
 * statement about an atom the graph already knew — so the union has to dedupe, or the
 * fan-out rates the same card twice for one attempt.
 */
function mergeAtoms(
  relationAtoms: PracticedAtomRef[],
  targets: Array<{ atomType: string; atomId: string }>,
): PracticedAtomRef[] {
  const merged = new Map<string, PracticedAtomRef>();
  for (const atom of [...relationAtoms, ...targets]) {
    merged.set(`${atom.atomType}:${atom.atomId}`, { atomType: atom.atomType, atomId: atom.atomId });
  }
  return [...merged.values()];
}
