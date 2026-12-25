import { jest } from '@jest/globals';
import { DisputeAdvisoryCommand } from '../../../../src/modules/attempts/application/commands/dispute-advisory/dispute-advisory.command.js';
import { DisputeAdvisoryHandler } from '../../../../src/modules/attempts/application/commands/dispute-advisory/dispute-advisory.handler.js';
import type { AdvisoryRow } from '../../../../src/modules/attempts/domain/ai-advisory.js';
import { Attempt } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';

// Plan 104, К4 — «I said something else» on a remark, «I disagree» on a speech task's mark.
const SAID = '2026-12-25T10:00:00.000Z';

function work({ ready = true, disputedAt = null as string | null } = {}): Attempt {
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
  if (ready) {
    attempt.settleAdvisory({
      status: 'ready',
      outcome: 'approved',
      score: 90,
      suggestedRating: 'GOOD',
      summary: 'Bra.',
      items: [{ itemId: 'text', sentenceIndex: 0, aspect: 'grammar', fragment: 'bor', comment: 'c', suggestion: 's', disputedAt }],
      marks: null,
      speech: null,
      speechMarks: [{ itemKey: null, taskKey: 'be.raad', result: 'no', reason: 'r' }],
      availableAt: null,
      errorCode: null,
      aiCallId: null,
      providerId: null,
      modelId: null,
      promptVersion: null,
    });
  }
  return attempt;
}

/** A store of one attempt: the write lands on the record as the SQL does. */
function setup(attempt: Attempt | null, beforeWrite: () => void = () => undefined) {
  const attempts = {
    findById: jest.fn(() => Promise.resolve(attempt)),
    save: jest.fn(),
    disputeAdvisoryRow: jest.fn((_id: string, row: AdvisoryRow, index: number, at: Date | null) => {
      beforeWrite();
      if (row === 'remark' && attempt!.selfRating !== null) return Promise.resolve(false);
      const advisory = attempt!.aiAdvisory!;
      (row === 'remark' ? advisory.items : advisory.speechMarks)[index].disputedAt = at?.toISOString() ?? null;
      return Promise.resolve(true);
    }),
  };
  const run = (row: AdvisoryRow, index = 0, disputed = true, userId = 'user-1') =>
    new DisputeAdvisoryHandler(attempts as never).execute(new DisputeAdvisoryCommand('att-1', userId, row, index, disputed));
  return { attempts, run };
}

describe('DisputeAdvisoryHandler', () => {
  it('withdraws a remark and takes it back; the review itself stays', async () => {
    const { attempts, run } = setup(work());

    const withdrawn = await run('remark');
    expect(withdrawn.value.remarks).toEqual([
      { itemId: 'text', sentenceIndex: 0, aspect: 'grammar', fragment: 'bor', comment: 'c', suggestion: 's', disputed: true },
    ]);
    expect(withdrawn.value).toMatchObject({ suggestedRating: 'GOOD', comment: 'Bra.' });

    expect((await run('remark', 0, false)).value.remarks[0].disputed).toBe(false);
    expect(attempts.save).not.toHaveBeenCalled();
  });

  it('records a disagreement with a mark and leaves the mark, after the rating too', async () => {
    const attempt = work();
    attempt.rateSelf('GOOD');
    const result = await setup(attempt).run('speech_mark');
    expect(result.value.speechMarks).toEqual([{ itemKey: null, taskKey: 'be.raad', result: 'no', reason: 'r', disputed: true }]);
  });

  it('keeps the first moment when said twice', async () => {
    const { attempts, run } = setup(work({ disputedAt: SAID }));
    expect((await run('remark')).value.remarks[0].disputed).toBe(true);
    expect(attempts.disputeAdvisoryRow).not.toHaveBeenCalled();
  });

  it('refuses a remark of rated work: its rule has gone', async () => {
    const attempt = work();
    attempt.rateSelf('HARD');
    const { attempts, run } = setup(attempt);
    expect((await run('remark')).error).toMatchObject({ code: 'ALREADY_RATED', rating: 'HARD' });
    expect(attempts.disputeAdvisoryRow).not.toHaveBeenCalled();
  });

  it('says the same when the rating lands between the read and the write', async () => {
    const attempt = work();
    const { run } = setup(attempt, () => attempt.rateSelf('GOOD'));
    expect((await run('remark')).error).toMatchObject({ code: 'ALREADY_RATED', rating: 'GOOD' });
  });

  it('refuses what is not there or not the learner\'s', async () => {
    expect((await setup(null).run('remark')).error).toEqual({ code: 'ATTEMPT_NOT_FOUND' });
    expect((await setup(work()).run('remark', 0, true, 'user-2')).error).toEqual({ code: 'FORBIDDEN' });
    expect((await setup(work({ ready: false })).run('remark')).error).toEqual({ code: 'NO_ADVISORY_REVIEW' });
    expect((await setup(work()).run('remark', 1)).error).toEqual({ code: 'ROW_NOT_FOUND' });
    expect((await setup(work()).run('speech_mark', 1)).error).toEqual({ code: 'ROW_NOT_FOUND' });
  });
});
