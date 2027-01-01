// What a model may rule on a live answer (plan 104, К1).

import { describe, expect, it } from 'vitest';

import { sampleDocument, SAMPLE_PROMPT_IDS } from './fixture.js';
import type { ReadAloudContent } from './model.js';
import { markKey, snapshotOf } from './rubric.js';
import { enoughReviewed, isByEar, machineCanReviewSpeech, scoreSpeechReview } from './speech-review.js';

const [P1, P2] = SAMPLE_PROMPT_IDS;

function dialogue(): ReadAloudContent {
  const ex = sampleDocument();
  return {
    ...ex,
    mode: 'dialogue',
    prompts: ex.prompts.map((p) => ({ ...p, text: '', turn: { situation: 'På jobben.', partner: 'Er du ferdig?' } })),
    review: { ...ex.review, aiStage: true },
  };
}

describe('isByEar', () => {
  it('knows the default rubric by id, whatever the author renamed', () => {
    expect(isByEar({ id: 'pron', name: 'Lyder' })).toBe(true);
    expect(isByEar({ id: 'flow', name: '' })).toBe(true);
    expect(isByEar({ id: 'content', name: 'Innhold' })).toBe(false);
  });

  it.each(['Uttale', 'Flyt og tempo', 'God intonasjon', 'Pronunciation', 'Fluency', 'Произношение', 'Беглость речи', 'Вимова'])(
    'knows an added criterion by its name: %s',
    (name) => expect(isByEar({ id: 'x7k2', name })).toBe(true),
  );

  it.each(['Språk og verbtid', 'Høflighet', 'Innhold', 'Uttrykk', 'Содержание', 'Inntrykk', 'Space for detail', 'Мова'])(
    'leaves a criterion of the words alone: %s',
    (name) => expect(isByEar({ id: 'x7k2', name })).toBe(false),
  );
});

describe('machineCanReviewSpeech', () => {
  it('takes a dialogue and a monologue the author opened to AI', () => {
    expect(machineCanReviewSpeech(dialogue())).toBe(true);
    const ex = dialogue();
    const plan = [{ id: 'a', text: 'Hva du gjorde i går', required: true }];
    expect(machineCanReviewSpeech({ ...ex, mode: 'monologue', prompts: ex.prompts.map((p) => ({ ...p, plan })) })).toBe(true);
  });

  it('refuses reading aloud, a switched-off stage and a prompt with nothing to answer', () => {
    const ex = dialogue();
    expect(machineCanReviewSpeech({ ...ex, mode: 'read' })).toBe(false);
    expect(machineCanReviewSpeech({ ...ex, review: { ...ex.review, aiStage: false } })).toBe(false);
    expect(machineCanReviewSpeech({ ...ex, review: { ...ex.review, ai: { ...ex.review.ai, transcript: false } } })).toBe(false);
    expect(
      machineCanReviewSpeech({ ...ex, prompts: [ex.prompts[0]!, { ...ex.prompts[1]!, turn: { situation: 'x', partner: ' ' } }] }),
    ).toBe(false);
  });
});

describe('scoreSpeechReview', () => {
  // pron ×2, flow ×1, content ×2 — only content is a criterion of the words here: 6 a prompt.
  const { criteria } = snapshotOf(sampleDocument());

  it('counts the prompts reviewed and the criteria of the words, nothing else', () => {
    const marks = { [markKey(P1, 'content')]: 2, [markKey(P1, 'pron')]: 3, [markKey(P2, 'content')]: 3 };
    expect(scoreSpeechReview(criteria, marks, [P1])).toEqual({
      prompts: [{ itemId: P1, points: 4, max: 6 }],
      points: 4,
      max: 6,
      percent: 67,
      missing: [],
    });
  });

  it('names the marks owed', () => {
    const score = scoreSpeechReview(criteria, { [markKey(P1, 'content')]: 0 }, [P1, P2]);
    expect(score.missing).toEqual([markKey(P2, 'content')]);
  });

  it('has no percent when there is nothing to mark', () => {
    expect(scoreSpeechReview(criteria, {}, []).percent).toBeNull();
    expect(scoreSpeechReview(criteria.filter((c) => c.id !== 'content'), {}, [P1])).toMatchObject({ max: 0, percent: null, missing: [] });
  });
});

describe('enoughReviewed', () => {
  it.each([
    [0, 0, false],
    [0, 2, false],
    [1, 4, false],
    [2, 4, true],
    [1, 2, true],
    [1, 3, false],
  ])('%i of %i → %s', (reviewed, total, enough) => expect(enoughReviewed(reviewed, total)).toBe(enough));
});
