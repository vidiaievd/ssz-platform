import { jest } from '@jest/globals';
import type { RubricSnapshot } from '@ssz/shared-kernel/writing-task';
import { PutAiAdvisoryHandler } from '../../../src/modules/ai-drafts/application/commands/put-ai-advisory/put-ai-advisory.handler.js';
import {
  PutAiAdvisoryCommand,
  type AdvisoryWrite,
  type AdvisoryWriteMeta,
} from '../../../src/modules/ai-drafts/application/commands/put-ai-advisory/put-ai-advisory.command.js';
import { ReviewScoring } from '../../../src/modules/attempts/application/services/review-scoring.js';
import { Attempt } from '../../../src/modules/attempts/domain/entities/attempt.entity.js';
import type { AttemptSpeechTask } from '../../../src/modules/attempts/domain/speech-task.js';
import { Result } from '../../../src/shared/kernel/result.js';

// Plan 91, 1.8-91, step 4 — ai-service's advisory review lands on the attempt as a suggestion.

/** The first sentence hit the key; the other two are the model's to rule on. */
const DETAILS = {
  totalItems: 3,
  items: [
    { itemId: 'i1', routing: 'pass', verdict: 'exact' },
    { itemId: 'i2', routing: 'teacher', verdict: 'near' },
    { itemId: 'i3', routing: 'teacher', verdict: 'off' },
  ],
};

/** Four criteria weighted 2/1/1/1 — 15 points in all, a pass at 8. */
const RUBRIC: RubricSnapshot = {
  criteria: [
    { id: 'task', name: 'Oppgaveløsning', desc: '', weight: 2, levels: ['', '', '', ''] },
    { id: 'struct', name: 'Struktur', desc: '', weight: 1, levels: ['', '', '', ''] },
    { id: 'lang', name: 'Språk', desc: '', weight: 1, levels: ['', '', '', ''] },
    { id: 'lexis', name: 'Ordforråd', desc: '', weight: 1, levels: ['', '', '', ''] },
  ],
  passScore: 8,
};

const META: AdvisoryWriteMeta = {
  aiCallId: '11111111-1111-4111-8111-111111111111',
  providerId: null,
  modelId: null,
  promptVersion: 'review_direct@2',
};

function closed(
  templateCode = 'translate_to_target',
  advisory = true,
  speechTasks: AttemptSpeechTask[] = [],
): Attempt {
  const attempt = Attempt.create({
    userId: 'user-1',
    exerciseId: 'ex-1',
    templateCode,
    targetLanguage: 'nb',
    difficultyLevel: 'B1',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    speechTasks,
    axes: { skills: [], focus: [] },
  });
  if (templateCode === 'writing_task') {
    attempt.submit({ text: 'Hei! Jeg skriver til deg om leiligheten.', ticked: [] }, 'hash');
    if (advisory) attempt.closeForAdvisory({ autoPassedItems: 0, totalItems: 1 }, RUBRIC);
    else attempt.closeWithoutReviewer();
  } else {
    attempt.submit([{ itemId: 'i1', text: 'Jeg har bodd i Tromsø i tre år.' }], 'hash');
    if (advisory) attempt.closeForAdvisory();
    else attempt.closeWithoutReviewer();
  }
  attempt.clearDomainEvents();
  return attempt;
}

function setup(attempt: Attempt | null, contentResult: Result<unknown, { statusCode: number }> | null = null) {
  const attempts = {
    findById: jest.fn(() => Promise.resolve(attempt)),
    save: jest.fn(() => Promise.resolve()),
    settleAdvisory: jest.fn((_a: Attempt) => Promise.resolve(true)),
  };
  const validator = {
    validate: jest.fn(() => Promise.resolve(Result.ok({ correct: false, score: 0, details: DETAILS, requiresReview: true }))),
  };
  const contentClient = {
    getExerciseForAttempt: jest.fn(() =>
      Promise.resolve(
        contentResult ??
          Result.ok({
            exercise: { content: {}, expectedAnswers: {}, answerCheckSettings: null },
            template: { answerSchema: {}, defaultCheckSettings: {} },
          }),
      ),
    ),
  };
  const handler = new PutAiAdvisoryHandler(
    attempts as never,
    new ReviewScoring(validator as never, contentClient as never),
  );
  const put = (write: AdvisoryWrite, meta: AdvisoryWriteMeta = META) =>
    handler.execute(new PutAiAdvisoryCommand('attempt-1', write, meta));
  return { put, attempts };
}

const ready = (decisions: Array<{ itemId: string; approved: boolean }>, outcome: 'approved' | 'returned' = 'approved'): AdvisoryWrite => ({
  status: 'ready',
  items: [{ itemId: 'i3', sentenceIndex: 3, aspect: 'grammar', fragment: 'bor', comment: 'Perfektum.', suggestion: 'har bodd' }],
  summary: 'Nesten.',
  marks: null,
  verdict: { outcome, decisions },
});

describe('PutAiAdvisoryHandler', () => {
  it('suggests GOOD when the model approves everything the machine left open', async () => {
    const attempt = closed();
    const { put, attempts } = setup(attempt);
    const result = await put(ready([{ itemId: 'i2', approved: true }, { itemId: 'i3', approved: true }]));

    expect(result.isOk).toBe(true);
    expect(result.value).toMatchObject({ status: 'ready', outcome: 'approved', score: 100, suggestedRating: 'GOOD', summary: 'Nesten.' });
    expect(attempts.settleAdvisory).toHaveBeenCalledWith(attempt);
    expect(attempts.save).not.toHaveBeenCalled();
    // Nothing else moves, and nothing is published.
    expect(attempt.status).toBe('NO_REVIEWER');
    expect(attempt.scoreValue).toBeNull();
    expect(attempt.getDomainEvents()).toHaveLength(0);
  });

  it('suggests HARD on approved work below the bar (2 of 3 = 67)', async () => {
    const { put } = setup(closed());
    const result = await put(ready([{ itemId: 'i2', approved: true }, { itemId: 'i3', approved: false }]));
    expect(result.value).toMatchObject({ score: 67, suggestedRating: 'HARD' });
  });

  it('suggests AGAIN on returned work', async () => {
    const { put } = setup(closed());
    const result = await put(ready([{ itemId: 'i2', approved: false }, { itemId: 'i3', approved: false }], 'returned'));
    expect(result.value).toMatchObject({ outcome: 'returned', suggestedRating: 'AGAIN' });
  });

  it('refuses a verdict that leaves an open item unruled', async () => {
    const { put, attempts } = setup(closed());
    const result = await put(ready([{ itemId: 'i2', approved: true }]));
    expect(result.isFail && result.error).toEqual({ code: 'VERDICT_INCOMPLETE', missing: ['i3'] });
    expect(attempts.settleAdvisory).not.toHaveBeenCalled();
  });

  it('rules an essay by its marks against the rubric frozen at hand-in', async () => {
    const { put } = setup(closed('writing_task'));
    const result = await put({
      status: 'ready',
      items: [],
      summary: 'Bra.',
      marks: [
        { criterionId: 'task', mark: 3, reason: 'r' },
        { criterionId: 'struct', mark: 2, reason: 'r' },
        { criterionId: 'lang', mark: 2, reason: 'r' },
        { criterionId: 'lexis', mark: 2, reason: 'r' },
      ],
      verdict: { outcome: 'returned', decisions: [] },
    });
    // 6 + 2 + 2 + 2 = 12 of 15 = 80 — a pass, so `approved` whatever the model's outcome said.
    expect(result.value).toMatchObject({ outcome: 'approved', score: 80, suggestedRating: 'GOOD' });
  });

  it('keeps the marks on the work\'s own speech tasks, apart from the score (plan 104, К4)', async () => {
    const criteria = { yes: 'Ber om råd.', partly: 'Forteller bare om problemet.' };
    const attempt = closed('translate_to_target', true, [
      { itemKey: null, taskKey: 'be.raad', criteria },
      { itemKey: 'i2', taskKey: 'forstaa.bekrefte', criteria },
      // No criteria: a teacher's task, a model gives it no mark (Р13).
      { itemKey: null, taskKey: 'avslutte', criteria: null },
    ]);
    const { put } = setup(attempt);
    const mark = (itemKey: string | null, taskKey: string) => ({ itemKey, taskKey, result: 'no' as const, reason: 'r' });
    const result = await put({
      ...ready([{ itemId: 'i2', approved: true }, { itemId: 'i3', approved: true }]),
      speechMarks: [mark('i2', 'forstaa.bekrefte'), mark(null, 'avslutte'), mark(null, 'egen.ukjent'), mark(null, 'be.raad')],
    } as AdvisoryWrite);

    expect(result.value.speechMarks).toEqual([mark(null, 'be.raad'), mark('i2', 'forstaa.bekrefte')]);
    // «Not done» twice, and the suggestion is still the translations' own.
    expect(result.value).toMatchObject({ score: 100, suggestedRating: 'GOOD' });
  });

  it('writes failed and refused without a suggestion, and without reading content', async () => {
    const failed = setup(closed());
    expect((await failed.put({ status: 'failed', errorCode: 'timeout' })).value).toMatchObject({
      status: 'failed',
      errorCode: 'timeout',
      suggestedRating: null,
    });
    const refused = setup(closed());
    const result = await refused.put(
      { status: 'refused', reason: 'refused_quota' },
      { aiCallId: null, providerId: null, modelId: null, promptVersion: null },
    );
    expect(result.value).toMatchObject({ status: 'refused', errorCode: 'refused_quota', aiCallId: null });
  });

  it('refuses a second write: ADVISORY_EXISTS', async () => {
    const attempt = closed();
    const { put } = setup(attempt);
    await put({ status: 'failed', errorCode: 'timeout' });
    const again = await put(ready([{ itemId: 'i2', approved: true }, { itemId: 'i3', approved: true }]));
    expect(again.isFail && again.error).toEqual({ code: 'ADVISORY_EXISTS' });
  });

  it('answers ADVISORY_EXISTS when another write settled the stored row in between', async () => {
    const { put, attempts } = setup(closed());
    attempts.settleAdvisory.mockResolvedValueOnce(false);
    const result = await put({ status: 'failed', errorCode: 'timeout' });
    expect(result.isFail && result.error).toEqual({ code: 'ADVISORY_EXISTS' });
  });

  it('refuses work nobody asked a review for, and an unknown attempt', async () => {
    expect((await setup(closed('translate_to_target', false)).put({ status: 'failed', errorCode: 'x' })).error).toEqual({
      code: 'NO_ADVISORY_REQUESTED',
    });
    expect((await setup(null).put({ status: 'failed', errorCode: 'x' })).error).toEqual({ code: 'ATTEMPT_NOT_FOUND' });
  });

  it('tells a deleted exercise from an unreachable content-service', async () => {
    const gone = setup(closed(), Result.fail({ statusCode: 404 }));
    expect((await gone.put(ready([]))).error).toEqual({ code: 'EXERCISE_GONE' });
    const down = setup(closed(), Result.fail({ statusCode: 503 }));
    expect((await down.put(ready([]))).error).toEqual({ code: 'CONTENT_UNAVAILABLE' });
  });
});
