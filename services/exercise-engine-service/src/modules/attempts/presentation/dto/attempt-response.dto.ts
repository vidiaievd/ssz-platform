import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdvisoryDto } from './advisory.dto.js';
import type { SegmentState } from '@ssz/shared-kernel/dictation';
import { PendingAiVerdictDto } from './my-submissions.dto.js';

export class AttemptResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  exerciseId!: string;

  @ApiPropertyOptional({ nullable: true })
  assignmentId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  enrollmentId!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'The school whose queue reads work this attempt routes for review. Null for a learner ' +
      'with no school: their routed work is read by a model or by nobody (plan 79, 2.1c), and ' +
      'a client waiting on it must not say «your teacher».',
  })
  schoolId!: string | null;

  @ApiProperty()
  templateCode!: string;

  @ApiProperty()
  targetLanguage!: string;

  @ApiProperty()
  difficultyLevel!: string;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  score!: number | null;

  @ApiPropertyOptional({ nullable: true })
  passed!: boolean | null;

  @ApiProperty()
  timeSpentSeconds!: number;

  @ApiProperty()
  startedAt!: string;

  @ApiPropertyOptional({ nullable: true })
  submittedAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  scoredAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  feedback!: unknown;

  @ApiProperty({ description: 'PRACTICE or GRADED, fixed when the attempt started' })
  checkMode!: string;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "The learner's own answer, exactly as submitted. Shape depends on templateCode. " +
      'Always returned — it is what they typed, read back to them.',
  })
  submittedAnswer!: unknown;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Validator output for the submission. PRACTICE attempts only: some validators ' +
      'put the expected answer in here, and a GRADED attempt withheld it by design.',
  })
  validationDetails!: unknown;

  @ApiProperty({ description: 'Whether the learner asked to be shown the answers.' })
  answersRevealed!: boolean;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'The unfinished answer, as last autosaved. This is what a runner reloads into ' +
      'the page after a closed tab or a dead battery. Null once the attempt is no ' +
      'longer in progress, and null for a runner that never saved one.',
  })
  draftAnswer!: unknown;

  @ApiPropertyOptional({ nullable: true, description: 'When the draft was last taken.' })
  draftSavedAt!: string | null;

  @ApiProperty({
    description:
      'Questions of a `short_answer` set already handed in on this attempt, oldest ' +
      'first. Empty for every other template — it is the only one that takes answers ' +
      'before the attempt closes. A runner re-entering a set reads this to know which ' +
      'question it is on; the texts are the learner\'s own and the verdicts are the ' +
      'ones they were already shown.',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        questionId: { type: 'string' },
        text: { type: 'string' },
        verdict: { type: 'string', enum: ['pass', 'partial', 'fail'] },
      },
    },
  })
  answeredQuestions!: Array<{ questionId: string; text: string; verdict: string }>;

  @ApiProperty({
    description:
      'Sentences of a `sentence_schema` set already worked on in this attempt. Empty ' +
      'for every other template. A runner re-entering the set puts the boards back from ' +
      'this; `revealed` marks a sentence the student was shown, which is closed and ' +
      'scores nothing.',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        rowId: { type: 'string' },
        attempts: { type: 'integer' },
        placement: {
          type: 'object',
          additionalProperties: { type: 'array', items: { type: 'string' } },
        },
        solved: { type: 'boolean' },
        revealed: { type: 'boolean' },
      },
    },
  })
  checkedRows!: Array<{
    rowId: string;
    attempts: number;
    placement: Record<string, string[]>;
    solved: boolean;
    revealed: boolean;
  }>;

  @ApiProperty({
    description:
      'Questions already picked at in this attempt — `multiple_choice` only, and empty ' +
      'for a fresh attempt. A resumed set reads it to know which questions are finished ' +
      'and which options a 50/50 has already dimmed. `picks` is the score: only a ' +
      'first-attempt hit counts, so a reload must not hand out a fresh first try.',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        questionId: { type: 'string' },
        picks: { type: 'array', items: { type: 'string' } },
        eliminated: { type: 'array', items: { type: 'string' } },
        correct: { type: 'boolean' },
        closed: { type: 'boolean' },
        revealed: { type: 'boolean' },
      },
    },
  })
  pickedOptions!: Array<{
    questionId: string;
    picks: string[];
    eliminated: string[];
    correct: boolean;
    closed: boolean;
    revealed: boolean;
  }>;

  @ApiProperty({
    description:
      'Questions already worked on in this attempt — `highlight_in_text` only, and empty ' +
      'for any other template or a fresh attempt. A resumed exercise reads it to put the ' +
      'question rail back and to open the first question still open on the check after its ' +
      'last; the first check of each question is the evidence, so it must not be replayed.',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        questionId: { type: 'string' },
        checks: { type: 'integer' },
        firstScore: { type: 'number', nullable: true },
        firstPassed: { type: 'boolean', nullable: true },
        passed: { type: 'boolean' },
        revealed: { type: 'boolean' },
        closed: { type: 'boolean' },
      },
    },
  })
  questionStates!: Array<{
    questionId: string;
    checks: number;
    firstScore: number | null;
    firstPassed: boolean | null;
    passed: boolean;
    revealed: boolean;
    closed: boolean;
  }>;

  @ApiProperty({
    description:
      'Segments already worked on in this attempt — `dictation` only, and empty for any ' +
      'other template or a fresh attempt. A resumed dictation reads it to put the rail back, ' +
      'to reopen the first segment still open on the check after its last with the last ' +
      'checked text in the field, and to draw the summary (last line, first-check score), the ' +
      'revealed sentences and the transcript drawer again. The first ' +
      'check of each segment is the record, so a reload must not hand out a fresh one.',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        segmentId: { type: 'string' },
        checks: { type: 'integer' },
        firstScore: { type: 'number', nullable: true, description: '0..1' },
        firstPassed: { type: 'boolean', nullable: true },
        passed: { type: 'boolean' },
        revealed: { type: 'boolean' },
        closed: { type: 'boolean' },
        lastText: { type: 'string', description: 'The last checked text' },
        lastCheckAt: { type: 'number', nullable: true, description: 'Epoch ms' },
        first: {
          type: 'object',
          nullable: true,
          description: 'The first check: word counters, error classes, wrong focus ids, ops',
        },
        last: {
          type: 'object',
          nullable: true,
          description: 'The last check as shown — pct, word counters, ops — for the summary line',
        },
        key: {
          type: 'object',
          nullable: true,
          description: 'The sentence with its reason and focus words, once revealed',
        },
        transcriptSlice: {
          type: 'string',
          nullable: true,
          description: 'The sentence for the transcript drawer, once the segment closed',
        },
      },
    },
  })
  segmentStates!: SegmentState[];

  @ApiPropertyOptional({
    nullable: true,
    description:
      "The teacher's word on the submission as a whole, once one has read it. Written " +
      'for the learner — the only place this template can say why something was wrong.',
  })
  reviewComment!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'What the teacher decided per item: Array<{ itemId, approved, comment? }>. Carries ' +
      'no answer key — only the verdict and the words the teacher chose to write.',
  })
  reviewDecisions!: unknown;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'The mark 0-3 the teacher set per criterion, for the templates graded out of a ' +
      'rubric. Null until a verdict has been delivered: an unmarked rubric is not a ' +
      'row of zeroes, and a learner shown one would read a grade nobody gave.',
  })
  rubricMarks!: unknown;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'The criteria those marks were set against, frozen when the work was queued — ' +
      'name, description, weight and the four level descriptors. Sent only alongside a ' +
      'delivered verdict, which is what makes the descriptors safe to show: before the ' +
      'mark they are part of the answer key (plan 50 §4).',
  })
  rubricSnapshot!: unknown;

  @ApiPropertyOptional({ nullable: true, description: 'When the verdict was delivered — by a teacher or a model.' })
  reviewedAt!: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Which teacher read it. An id, so that a client can put a name to a verdict — the ' +
      'learner is already told who marked their work on their own submissions screen.',
  })
  reviewedByUserId!: string | null;

  @ApiPropertyOptional({
    enum: ['teacher', 'ai'],
    nullable: true,
    description:
      'Who delivered the verdict (plan 79, 2.3). `ai` — a model reviewed the work of a learner ' +
      'nobody reviews; the client must say so, and reads the remarks from `GET …/ai-review`. ' +
      'Null while nothing was delivered.',
  })
  reviewedBy!: 'teacher' | 'ai' | null;

  @ApiPropertyOptional({
    type: PendingAiVerdictDto,
    nullable: true,
    description:
      'A school that has a model answer first (plan 80): the model’s verdict while the teacher’s is ' +
      'awaited — not counted yet; the client labels it «проверено ИИ, ждёт учителя» and reads the ' +
      'remarks from `GET …/ai-review`. Null once a verdict counts, and everywhere else.',
  })
  provisionalVerdict!: PendingAiVerdictDto | null;

  @ApiProperty({
    example: false,
    description:
      'The school has a model answer this work first (plan 80): while ROUTED_FOR_REVIEW the learner ' +
      'waits for `provisionalVerdict`, then for the teacher\'s (OQ-110).',
  })
  aiFirst!: boolean;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description:
      'The author\'s answer for one of the six free-form templates (plan 91, 1a.3a), by `templateCode`: ' +
      '`writing_task` { model, points, rubric }, `error_correction` { items[{ id, wrong, corrected, ' +
      'alternatives, fixes[{ wrong, fix, type, note }] }] }, `translate_*` { items[{ id, source, target, ' +
      'alternatives, why }] }, `read_aloud` { mode, prompts[{ id, label, text?, model? }], rubric }, ' +
      '`short_answer` { questions[{ id, prompt, model, why }] }. Opens by the author\'s `showModel` / ' +
      '`showRefs`: `afterGraded` on SCORED or NO_REVIEWER, `afterSubmit` / `onClose` once handed in ' +
      '(ROUTED_FOR_REVIEW too), `never` — null. Null while in progress or RETURNED. Only on the read of ' +
      'one attempt and in the submit answer; null in lists.',
  })
  key!: object | null;

  @ApiPropertyOptional({
    enum: ['GOOD', 'HARD', 'AGAIN'],
    nullable: true,
    description:
      'The learner\'s own rating of work nobody reviews (plan 91, 1a.3c), once given by ' +
      '`POST …/self-rating`. Null until then, and on every other status — a NO_REVIEWER attempt with ' +
      'a null here is waiting for the learner\'s rating.',
  })
  selfRating!: 'GOOD' | 'HARD' | 'AGAIN' | null;

  @ApiPropertyOptional({ nullable: true, example: '2026-11-29T12:00:00.000Z' })
  selfRatedAt!: string | null;

  @ApiPropertyOptional({
    type: AdvisoryDto,
    nullable: true,
    description:
      'A model\'s advisory review of this NO_REVIEWER work (plan 91, 1.8-91): its remarks and the rating it ' +
      'suggests beside the learner\'s three buttons. Null when none was asked for.',
  })
  advisory!: AdvisoryDto | null;
}

export class ListAttemptsResponseDto {
  @ApiProperty({ type: [AttemptResponseDto] })
  items!: AttemptResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  offset!: number;
}
