import { jest } from '@jest/globals';
import { PruneGapCardsHandler } from '../../../../../src/modules/srs/application/commands/prune-gap-cards.handler.js';
import { PruneGapCardsCommand } from '../../../../../src/modules/srs/application/commands/prune-gap-cards.command.js';
import type { ISrsRepository } from '../../../../../src/modules/srs/domain/repositories/srs-repository.interface.js';

// Plan 68: a gap card on a deleted piece is never rated again, so it goes.

const EXERCISE_ID = 'eeeeeeee-0000-4000-8000-000000000001';

function makeDeps(learners: string[]) {
  const repo = {
    deleteGapCardsExcept: jest
      .fn<(exerciseId: string, keep: readonly string[]) => Promise<string[]>>()
      .mockResolvedValue(learners),
  } as unknown as ISrsRepository;
  return { repo };
}

describe('PruneGapCardsHandler', () => {
  it('deletes the cards of pieces the exercise no longer has', async () => {
    const { repo } = makeDeps(['u1', 'u2']);
    const handler = new PruneGapCardsHandler(repo);

    const pruned = await handler.execute(new PruneGapCardsCommand(EXERCISE_ID, ['s1', 's3']));

    expect(pruned).toBe(2);
    expect(repo.deleteGapCardsExcept).toHaveBeenCalledWith(EXERCISE_ID, ['s1', 's3']);
  });

  it('answers 0 when nobody held a card on a deleted piece', async () => {
    const { repo } = makeDeps([]);
    const handler = new PruneGapCardsHandler(repo);

    expect(await handler.execute(new PruneGapCardsCommand(EXERCISE_ID, ['s1']))).toBe(0);
  });
});
