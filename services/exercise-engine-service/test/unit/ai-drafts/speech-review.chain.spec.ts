import 'reflect-metadata';
import { jest } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  sampleDocument,
  SAMPLE_PROMPT_IDS,
  toContent,
  toExpectedAnswers,
  type ReadAloudContent,
} from '@ssz/shared-kernel/read-aloud';
import { ReadAloudValidator } from '../../../src/infrastructure/validation/validators/read-aloud.validator.js';
import { PutAiAdvisoryCommand } from '../../../src/modules/ai-drafts/application/commands/put-ai-advisory/put-ai-advisory.command.js';
import { PutAiAdvisoryHandler } from '../../../src/modules/ai-drafts/application/commands/put-ai-advisory/put-ai-advisory.handler.js';
import { GetReviewSubjectHandler } from '../../../src/modules/ai-drafts/application/queries/get-review-subject/get-review-subject.handler.js';
import {
  GetReviewSubjectQuery,
  type SubjectCapability,
} from '../../../src/modules/ai-drafts/application/queries/get-review-subject/get-review-subject.query.js';
import type { SpeechSubject } from '../../../src/modules/ai-drafts/application/queries/get-review-subject/speech-subject.js';
import {
  PutAiAdvisoryDto,
  toAdvisoryMeta,
  toAdvisoryWrite,
} from '../../../src/modules/ai-drafts/presentation/dto/put-ai-advisory.dto.js';
import { SubmitAnswerCommand } from '../../../src/modules/attempts/application/commands/submit-answer/submit-answer.command.js';
import { SubmitAnswerHandler } from '../../../src/modules/attempts/application/commands/submit-answer/submit-answer.handler.js';
import { ReviewContextResolver } from '../../../src/modules/attempts/application/services/review-context-resolver.js';
import { ReviewScoring } from '../../../src/modules/attempts/application/services/review-scoring.js';
import { ReviewerResolver } from '../../../src/modules/attempts/application/services/reviewer-resolver.js';
import { advisoryView } from '../../../src/modules/attempts/domain/ai-advisory.js';
import { Attempt } from '../../../src/modules/attempts/domain/entities/attempt.entity.js';
import type { AttemptSpeechTask } from '../../../src/modules/attempts/domain/speech-task.js';
import { AttemptMapper } from '../../../src/modules/attempts/infrastructure/persistence/attempt.mapper.js';
import { Result } from '../../../src/shared/kernel/result.js';

// Plan 104, К1 — a live answer from the hand-in to the learner's screen, with a scripted agent in
// ai-service's place. The attempt passes through its database row between every two steps.

const [P1, P2] = SAMPLE_PROMPT_IDS;

const dialogue = (): ReadAloudContent => {
  const doc = sampleDocument();
  doc.mode = 'dialogue';
  doc.review.aiStage = true;
  doc.prompts[0]!.turn = { situation: 'Kunden ringer.', partner: 'Når er dere ferdige?' };
  doc.prompts[1]!.turn = { situation: 'Kunden ringer igjen.', partner: 'Kan du sende en rapport?' };
  doc.prompts[0]!.model = 'Vi er ferdige på fredag.';
  doc.rubric.push({
    id: 'x1',
    name: 'Høflighet',
    desc: '',
    weight: 1,
    levels: ['a', 'b', 'c', 'd'],
    studentVisible: false,
  });
  return doc;
};

const TASKS: AttemptSpeechTask[] = [
  { itemKey: P1, taskKey: 'forstaa.bekrefte', criteria: { yes: 'Bekrefter fristen.', partly: 'Sier bare ja.' } },
  { itemKey: P2, taskKey: 'be.raad', criteria: null },
];

function stand(doc = dialogue()) {
  const start = Attempt.create({
    userId: 'user-1',
    exerciseId: 'ex-1',
    templateCode: 'read_aloud',
    targetLanguage: 'nb',
    difficultyLevel: 'B1',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    axes: { skills: ['spoken'], focus: [], modality: 'production' } as never,
    speechTasks: TASKS,
  });
  // The row, as Postgres would hand it back: JSON columns through JSON, dates as dates.
  let row: Record<string, unknown>;
  const store = (attempt: Attempt) => {
    const written = AttemptMapper.toPersistence(attempt) as unknown as Record<string, unknown>;
    const json = Object.fromEntries(
      Object.entries(written).map(([k, v]) =>
        [k, v === null || v === undefined || v instanceof Date ? v : JSON.parse(JSON.stringify(v))],
      ),
    );
    row = { ...row, ...json };
  };
  store(start);
  const load = () => AttemptMapper.toDomain(row as never);

  const attempts = {
    findById: async () => load(),
    save: async (a: Attempt) => store(a),
    settleAdvisory: async (a: Attempt) => {
      row = { ...row, aiAdvisory: JSON.parse(JSON.stringify(AttemptMapper.advisoryToPersistence(a.aiAdvisory!))) };
      return true;
    },
    findLatestReturned: async () => null,
  };
  const content = {
    getExerciseForAttempt: async () =>
      Result.ok({
        exercise: {
          id: 'ex-1',
          templateCode: 'read_aloud',
          targetLanguage: 'nb',
          content: toContent(doc),
          expectedAnswers: toExpectedAnswers(doc),
          answerCheckSettings: null,
        },
        template: { code: 'read_aloud', answerSchema: { type: 'object' }, defaultCheckSettings: {} },
        instruction: null,
      }),
    canViewExercise: jest.fn(async () => Result.ok(true)),
    getPracticedAtoms: async () => Result.ok([]),
    getExercisePlacement: async () => Result.fail({ statusCode: 404, message: 'Not placed' }),
  };
  const readAloud = new ReadAloudValidator();
  const publish = jest.fn<(key: string, payload: unknown) => Promise<void>>().mockResolvedValue(undefined);
  const media = {
    describe: async () =>
      Result.ok(
        ['a1', 'a2'].map((id) => ({
          id,
          ownerId: 'user-1',
          entityType: 'submission_recording',
          entityId: start.id,
          status: 'READY',
          mimeType: 'audio/webm',
          sizeBytes: 60000,
          durationMs: 20000,
        })),
      ),
  };
  const submitter = new SubmitAnswerHandler(
    attempts as never,
    content as never,
    { validate: async (input: never) => readAloud.validate(input) } as never,
    { generate: jest.fn() } as never,
    { publish } as never,
    new ReviewContextResolver(content as never, {
      resolveLearnerReviewContext: async () => Result.fail({ statusCode: 404, message: 'No context' }),
    } as never),
    undefined,
    media as never,
    new ReviewerResolver({ isEnabled: async (_p: unknown, key: string) => Result.ok(key === 'ai.review_advisory') } as never),
  );
  const subjects = new GetReviewSubjectHandler(
    attempts as never,
    { findByAttempt: async () => null } as never,
    content as never,
  );
  const writer = new PutAiAdvisoryHandler(attempts as never, new ReviewScoring({} as never, content as never));

  return {
    publish,
    load,
    view: () => advisoryView(load().aiAdvisory),
    submit: () =>
      submitter.execute(
        new SubmitAnswerCommand(
          start.id,
          'user-1',
          { recordings: [{ itemId: P1, assetId: 'a1', seconds: 20, takes: 1 }, { itemId: P2, assetId: 'a2', seconds: 20, takes: 1 }] },
          90,
          'nb',
        ),
      ),
    subject: (capability: SubjectCapability) => subjects.execute(new GetReviewSubjectQuery(start.id, capability)),
    put: async (body: Record<string, unknown>) => {
      const dto = plainToInstance(PutAiAdvisoryDto, body);
      const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
      if (errors.length > 0) throw new Error(errors.map((e) => e.toString()).join('\n'));
      return writer.execute(new PutAiAdvisoryCommand(start.id, toAdvisoryWrite(dto), toAdvisoryMeta(dto)));
    },
  };
}

const LEDGER = { promptVersion: 'speech_review@fake' };

/** The agent: marks every criterion and task it was handed; `unclear` names what it could not hear. */
const fakeAgent = (subject: SpeechSubject, unclear: string[] = []) => ({
  status: 'ready',
  ...LEDGER,
  summary: 'Du svarte på det kunden spurte om.',
  items: subject.prompts
    .filter((p) => !unclear.includes(p.itemId))
    .map((p, i) => ({ itemId: p.itemId, sentenceIndex: i + 1, aspect: 'grammar', fragment: 'vi ferdig', comment: 'Mangler «er».', suggestion: 'vi er ferdige' })),
  marks: null,
  ...(unclear.length < subject.prompts.length ? { verdict: { outcome: 'approved', decisions: [] } } : {}),
  speech: {
    prompts: subject.prompts.map((p) =>
      unclear.includes(p.itemId)
        ? { itemId: p.itemId, status: 'unclear', words: [{ text: 'mm', agreed: false }] }
        : {
            itemId: p.itemId,
            status: 'reviewed',
            words: [{ text: 'vi', agreed: true }, { text: 'tårene', agreed: false, other: 'tallene' }],
            marks: subject.criteria.map((c) => ({ criterionId: c.id, mark: 3, reason: 'Tydelig.' })),
          },
    ),
    speechMarks: subject.tasks.map(({ itemKey, taskKey }) => ({ itemKey, taskKey, result: 'partly', reason: 'Du sa bare ja.' })),
  },
});

describe('a live answer, hand-in to screen (plan 104, К1)', () => {
  it('is closed for advice, reviewed by the agent and read back by the learner', async () => {
    const s = stand();
    const submitted = await s.submit();
    expect(submitted.isOk).toBe(true);
    expect(submitted.value).toMatchObject({ reviewer: 'advisory', advisory: { status: 'pending', speech: null } });
    expect(s.load().status).toBe('NO_REVIEWER');
    expect(s.publish).toHaveBeenCalledWith(
      'exercise.attempt.advisory_requested',
      expect.objectContaining({ templateCode: 'read_aloud' }),
    );

    const { subject, skip } = (await s.subject('speech_review')).value;
    expect(skip).toBeNull();
    const speech = subject as SpeechSubject;
    expect(speech).toMatchObject({
      template: 'read_aloud',
      mode: 'dialogue',
      targetLanguage: 'nb',
      ai: { on: true },
      prompts: [
        { itemId: P1, situation: 'Kunden ringer.', partner: 'Når er dere ferdige?', example: 'Vi er ferdige på fredag.', assetId: 'a1' },
        { itemId: P2, partner: 'Kan du sende en rapport?', assetId: 'a2' },
      ],
      // Only the task with criteria (Р13).
      tasks: [{ itemKey: P1, taskKey: 'forstaa.bekrefte', yes: 'Bekrefter fristen.', partly: 'Sier bare ja.' }],
      carriedItemIds: [],
    });
    // Nothing judged by ear is asked of a model (Р8).
    expect(speech.criteria.map((c) => c.id)).toEqual(['content', 'x1']);

    expect((await s.put(fakeAgent(speech))).isOk).toBe(true);
    const view = s.view()!;
    expect(view).toMatchObject({
      status: 'ready',
      suggestedRating: 'GOOD',
      comment: 'Du svarte på det kunden spurte om.',
      speechMarks: [{ itemKey: P1, taskKey: 'forstaa.bekrefte', result: 'partly', reason: 'Du sa bare ja.' }],
      speech: { points: 18, max: 18 },
    });
    expect(view.speech?.prompts[0]?.words[1]).toEqual({ text: 'tårene', agreed: false, other: 'tallene' });
    // The line the author hid is not shown, and pronunciation is said to be left alone.
    expect(view.speech?.criteria.map((c) => [c.id, c.marked])).toEqual([['pron', false], ['flow', false], ['content', true]]);
    expect(view.speech?.prompts[0]?.marks.map((m) => m.criterionId)).toEqual(['content']);

    // The learner's word is still the one that counts, and it carries the advice beside it.
    const attempt = s.load();
    expect(attempt.scoreValue).toBeNull();
    expect(attempt.rateSelf('GOOD').isOk).toBe(true);
    expect((await s.subject('speech_review')).value.skip).toBe('ADVISORY_EXISTS');
  });

  it('shows a prompt nobody made out as unclear, and rates by the other', async () => {
    const s = stand();
    await s.submit();
    const subject = (await s.subject('speech_review')).value.subject as SpeechSubject;
    await s.put(fakeAgent(subject, [P1]));
    expect(s.view()).toMatchObject({
      suggestedRating: 'GOOD',
      speechMarks: [],
      speech: { points: 9, max: 9, prompts: [{ itemId: P1, status: 'unclear', marks: [], points: null }, { itemId: P2, status: 'reviewed' }] },
    });
  });

  it('is ready without a suggestion, and without a verdict, when nothing was made out', async () => {
    const s = stand();
    await s.submit();
    const subject = (await s.subject('speech_review')).value.subject as SpeechSubject;
    expect((await s.put(fakeAgent(subject, [P1, P2]))).isOk).toBe(true);
    expect(s.view()).toMatchObject({ status: 'ready', suggestedRating: null, remarks: [], speech: { max: 0 } });
  });

  it('tells the learner when reviews come back', async () => {
    const s = stand();
    await s.submit();
    await s.put({ status: 'refused', reason: 'quota_exhausted', availableAt: '2027-01-14T00:00:00Z', ...LEDGER });
    expect(s.view()).toMatchObject({ status: 'unavailable', availableAt: '2027-01-14T00:00:00.000Z' });
  });

  it('refuses a review of the wrong kind or an unfinished one, and leaves the record waiting', async () => {
    const s = stand();
    await s.submit();
    const subject = (await s.subject('speech_review')).value.subject as SpeechSubject;
    const { speech: _none, ...asText } = fakeAgent(subject);
    expect((await s.put(asText)).error).toEqual({ code: 'TEMPLATE_NOT_SUPPORTED' });
    const half = fakeAgent(subject);
    half.speech.prompts.pop();
    expect((await s.put(half)).error).toEqual({ code: 'VERDICT_INCOMPLETE', missing: [P2] });
    expect(s.view()?.status).toBe('pending');
  });

  it('is not handed to the text review nor, for a reading, to this one', async () => {
    const s = stand();
    await s.submit();
    expect((await s.subject('review_advisory')).value.skip).toBe('TEMPLATE_NOT_SUPPORTED');

    const reading = stand({ ...dialogue(), mode: 'read' });
    const row = reading.load();
    row.submit({ recordings: [{ itemId: P1, assetId: 'a1', seconds: 20, takes: 1 }] }, 'hash');
    row.closeForAdvisory();
    const handler = new GetReviewSubjectHandler(
      { findById: async () => row } as never,
      { findByAttempt: async () => null } as never,
      {
        getExerciseForAttempt: async () =>
          Result.ok({ exercise: { content: toContent(sampleDocument()), expectedAnswers: toExpectedAnswers(sampleDocument()) } }),
      } as never,
    );
    expect((await handler.execute(new GetReviewSubjectQuery(row.id, 'speech_review'))).value.skip).toBe('TEMPLATE_NOT_SUPPORTED');
  });
});

describe('PutAiAdvisoryDto', () => {
  const problems = async (body: Record<string, unknown>) =>
    (await validate(plainToInstance(PutAiAdvisoryDto, body), { whitelist: true, forbidNonWhitelisted: true })).map((e) => e.property);

  it('wants a verdict from a text review, and lets a live one go without', async () => {
    const base = { status: 'ready', items: [], marks: null, ...LEDGER };
    expect(await problems(base)).toEqual(['verdict']);
    expect(await problems({ ...base, speech: { prompts: [] } })).toEqual([]);
    expect(await problems({ ...base, speech: { prompts: [] }, verdict: { outcome: 'maybe' } })).toEqual(['verdict']);
  });

  it('refuses a task mark outside done / half done / not done', async () => {
    const speech = { prompts: [], speechMarks: [{ itemKey: null, taskKey: 'be.raad', result: 'good', reason: 'x' }] };
    expect(await problems({ status: 'ready', items: [], marks: null, ...LEDGER, speech })).toEqual(['speech']);
  });
});

describe('AttemptMapper and the rubric of a read_aloud (1.8-204)', () => {
  it('keeps the mode and the hidden criteria through a load and a save', async () => {
    const s = stand();
    await s.submit();
    const again = AttemptMapper.toPersistence(s.load()).rubricSnapshot as unknown as {
      mode: string;
      criteria: Array<{ id: string; studentVisible: boolean }>;
    };
    expect(again.mode).toBe('dialogue');
    expect(again.criteria.find((c) => c.id === 'x1')?.studentVisible).toBe(false);
  });
});
