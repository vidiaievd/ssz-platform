import { jest } from '@jest/globals';
import { SelfRateHandler } from '../../../../src/modules/attempts/application/commands/self-rate/self-rate.handler.js';
import { SelfRateCommand } from '../../../../src/modules/attempts/application/commands/self-rate/self-rate.command.js';
import { Attempt } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';

// Plan 91, step 1a.3c — `POST …/attempts/:id/self-rating`.
const closed = (templateCode = 'writing_task', submitted: unknown = {}) => {
  const attempt = Attempt.create({
    userId: 'user-1',
    exerciseId: 'ex-1',
    templateCode,
    targetLanguage: 'no',
    difficultyLevel: 'B1',
    checkMode: 'PRACTICE',
    practicedAtoms: [],
    axes: { skills: [], focus: [] },
  });
  attempt.submit(submitted, 'h');
  attempt.closeWithoutReviewer();
  attempt.clearDomainEvents();
  return attempt;
};

function makeHandler(attempt: Attempt | null) {
  const attempts = {
    findById: jest.fn((): Promise<Attempt | null> => Promise.resolve(attempt)),
    save: jest.fn(() => Promise.resolve()),
  };
  const published: Array<{ type: string; payload: Record<string, unknown> }> = [];
  const publisher = {
    publish: jest.fn((type: string, payload: Record<string, unknown>) => {
      published.push({ type, payload });
      return Promise.resolve();
    }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handler = new SelfRateHandler(attempts as any, publisher as any);
  return { handler, attempts, published };
}

describe('SelfRateHandler', () => {
  it('stores the rating, then publishes it as a completed attempt', async () => {
    const attempt = closed();
    const { handler, attempts, published } = makeHandler(attempt);

    const result = await handler.execute(new SelfRateCommand(attempt.id, 'user-1', 'GOOD'));

    expect(result.isOk).toBe(true);
    expect(result.value).toMatchObject({ attemptId: attempt.id, rating: 'GOOD' });
    expect(attempts.save).toHaveBeenCalledTimes(1);
    expect(published).toHaveLength(1);
    expect(published[0].type).toBe('exercise.attempt.completed');
    expect(published[0].payload).toMatchObject({
      // What ties the rating to the rules a review of this work named (plan 104, К4).
      attemptId: attempt.id,
      score: 90,
      selfRated: true,
      completed: true,
    });
  });

  describe('the rules of the advisory review (plan 104, К4)', () => {
    const rule = (atomId: string) => ({ atomType: 'grammar_rule_atom' as const, atomId });
    const remark = (atomId: string | null, disputedAt: string | null = null) => ({
      itemId: 'text',
      sentenceIndex: 0,
      aspect: 'grammar',
      fragment: 'bor',
      comment: 'c',
      suggestion: 's',
      ...(atomId ? { atomRef: rule(atomId) } : {}),
      disputedAt,
    });
    const reviewed = (items: ReturnType<typeof remark>[], status: 'ready' | 'pending' = 'ready') => {
      const attempt = Attempt.create({
        userId: 'user-1',
        exerciseId: 'ex-1',
        templateCode: 'writing_task',
        targetLanguage: 'nb',
        difficultyLevel: 'B1',
        checkMode: 'PRACTICE',
        practicedAtoms: [],
        axes: { skills: [], focus: [] },
      });
      attempt.submit({}, 'h');
      attempt.closeForAdvisory();
      if (status === 'ready') {
        attempt.settleAdvisory({
          status: 'ready', outcome: null, score: null, suggestedRating: null, summary: null, items,
          marks: null, speech: null, speechMarks: [], availableAt: null, errorCode: null,
          aiCallId: null, providerId: null, modelId: null, promptVersion: null,
        });
      }
      attempt.clearDomainEvents();
      return attempt;
    };
    const FLAGGED = 'exercise.feedback.atoms_flagged';

    it.each(['GOOD', 'HARD', 'AGAIN'] as const)('go out after the rating %s, each once, without the withdrawn ones', async (rating) => {
      const attempt = reviewed([
        remark('nb:perfektum'),
        remark('nb:perfektum'),
        remark('nb:inversjon', '2026-12-25T10:00:00.000Z'),
        remark(null),
        remark('nb:passive.s-form'),
      ]);
      const { handler, published } = makeHandler(attempt);

      await handler.execute(new SelfRateCommand(attempt.id, 'user-1', rating));

      expect(published.map((p) => p.type)).toEqual(['exercise.attempt.completed', FLAGGED]);
      expect(published[1].payload).toMatchObject({ source: 'ai_advisory', attemptId: attempt.id, userId: 'user-1' });
      expect((published[1].payload.atoms as Array<{ atomId: string }>).map((a) => a.atomId)).toEqual([
        'nb:perfektum',
        'nb:passive.s-form',
      ]);
    });

    it('are read after the save, so a remark withdrawn meanwhile is not sent', async () => {
      const attempt = reviewed([remark('nb:perfektum')]);
      const { handler, attempts, published } = makeHandler(attempt);
      attempts.findById
        .mockResolvedValueOnce(attempt)
        .mockResolvedValueOnce(reviewed([remark('nb:perfektum', '2026-12-25T10:00:00.000Z')]));

      await handler.execute(new SelfRateCommand(attempt.id, 'user-1', 'GOOD'));
      expect(published.map((p) => p.type)).toEqual(['exercise.attempt.completed']);
    });

    it('stay behind when the learner rated before the review came, even if it lands during the save', async () => {
      const attempt = reviewed([], 'pending');
      const { handler, attempts, published } = makeHandler(attempt);
      attempts.findById.mockResolvedValueOnce(attempt).mockResolvedValueOnce(reviewed([remark('nb:perfektum')]));

      await handler.execute(new SelfRateCommand(attempt.id, 'user-1', 'GOOD'));
      expect(published.map((p) => p.type)).toEqual(['exercise.attempt.completed']);
    });

    it('do not fail the rating when they cannot be read', async () => {
      const attempt = reviewed([remark('nb:perfektum')]);
      const { handler, attempts } = makeHandler(attempt);
      attempts.findById.mockResolvedValueOnce(attempt).mockRejectedValueOnce(new Error('db down'));

      const result = await handler.execute(new SelfRateCommand(attempt.id, 'user-1', 'GOOD'));
      expect(result.isOk).toBe(true);
    });
  });

  it('rates the prompts a read_aloud recorded, leaving a carried one out', async () => {
    const attempt = closed('read_aloud', {
      recordings: [
        { itemId: 'p1', assetId: 'a1', seconds: 12 },
        {
          itemId: 'p2',
          assetId: 'a2',
          seconds: 10,
          carried: { attemptId: 'prev', attempt: 1, points: 8, max: 10, comment: 'Bra.' },
        },
        { itemId: 'p3', assetId: 'a3', seconds: 14 },
      ],
    });
    const { handler, published } = makeHandler(attempt);

    await handler.execute(new SelfRateCommand(attempt.id, 'user-1', 'AGAIN'));

    const gaps = published[0].payload.gapResults as Array<{ gapKey: string; score: number }>;
    expect(gaps.map((g) => [g.gapKey, g.score])).toEqual([
      ['p1', 0],
      ['p3', 0],
    ]);
  });

  it('answers ALREADY_RATED with the rating that stands, publishing nothing', async () => {
    const attempt = closed();
    attempt.rateSelf('HARD');
    attempt.clearDomainEvents();
    const { handler, attempts, published } = makeHandler(attempt);

    const result = await handler.execute(new SelfRateCommand(attempt.id, 'user-1', 'GOOD'));

    expect(result.isFail).toBe(true);
    expect(result.error).toMatchObject({ code: 'ALREADY_RATED', rating: 'HARD' });
    expect(attempts.save).not.toHaveBeenCalled();
    expect(published).toHaveLength(0);
  });

  it('refuses work a reviewer rules on', async () => {
    const attempt = Attempt.create({
      userId: 'user-1',
      exerciseId: 'ex-1',
      templateCode: 'writing_task',
      targetLanguage: 'no',
      difficultyLevel: 'B1',
      checkMode: 'PRACTICE',
      practicedAtoms: [],
      axes: { skills: [], focus: [] },
    });
    attempt.submit({}, 'h');
    attempt.routeForReview();
    const { handler, published } = makeHandler(attempt);

    const result = await handler.execute(new SelfRateCommand(attempt.id, 'user-1', 'GOOD'));

    expect(result.error).toMatchObject({ code: 'NOT_SELF_RATABLE', status: 'ROUTED_FOR_REVIEW' });
    expect(published).toHaveLength(0);
  });

  it('refuses someone else\'s attempt and an unknown one', async () => {
    const attempt = closed();
    expect(
      (await makeHandler(attempt).handler.execute(new SelfRateCommand(attempt.id, 'user-2', 'GOOD')))
        .error,
    ).toEqual({ code: 'FORBIDDEN' });
    expect(
      (await makeHandler(null).handler.execute(new SelfRateCommand('x', 'user-1', 'GOOD'))).error,
    ).toEqual({ code: 'ATTEMPT_NOT_FOUND' });
  });
});
