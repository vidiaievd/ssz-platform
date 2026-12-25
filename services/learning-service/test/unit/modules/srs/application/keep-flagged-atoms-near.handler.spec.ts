import { jest } from '@jest/globals';
import { KeepFlaggedAtomsNearHandler } from '../../../../../src/modules/srs/application/commands/keep-flagged-atoms-near.handler.js';
import { KeepFlaggedAtomsNearCommand } from '../../../../../src/modules/srs/application/commands/keep-flagged-atoms-near.command.js';
import { ReviewCard } from '../../../../../src/modules/srs/domain/entities/review-card.entity.js';
import type { AtomAddress, AtomFlagSource } from '../../../../../src/modules/srs/domain/repositories/atom-flag-log.interface.js';

const NOW = new Date('2026-12-25T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function card(atomId: string, dueInDays: number): ReviewCard {
  return ReviewCard.create('user-1', 'GRAMMAR_ATOM', atomId, 'grammar', NOW, new Date(NOW.getTime() + dueInDays * DAY));
}

async function run(cards: ReviewCard[], named: AtomAddress[]) {
  const repo = {
    findByUserAndContent: jest.fn((_u: string, _type: string, atomId: string) =>
      Promise.resolve(cards.find((c) => c.contentId === atomId) ?? null),
    ),
    save: jest.fn(),
    savePulledDue: jest.fn((_card: ReviewCard) => Promise.resolve()),
  };
  const flags = { namedOn: jest.fn((_u: string, _a: string, _s: readonly AtomFlagSource[]) => Promise.resolve(named)) };
  await new KeepFlaggedAtomsNearHandler(repo as never, flags as never, { now: () => NOW }).execute(
    new KeepFlaggedAtomsNearCommand('user-1', 'att-1'),
  );
  return { repo, flags };
}

describe('KeepFlaggedAtomsNearHandler (plan 104, К4)', () => {
  it('pulls again a rule the review named, after the rating of the same work pushed it away', async () => {
    const far = card('atom-far', 12);
    const soon = card('atom-soon', 0.5);
    const { repo, flags } = await run(
      [far, soon],
      ['atom-far', 'atom-soon', 'atom-none'].map((atomId) => ({ atomType: 'grammar_rule_atom', atomId })),
    );

    expect(flags.namedOn).toHaveBeenCalledWith('user-1', 'att-1', ['ai_review', 'ai_advisory']);
    expect(repo.savePulledDue.mock.calls).toEqual([[far]]);
    expect(far.dueAt).toEqual(new Date(NOW.getTime() + DAY));
    expect(soon.dueAt).toEqual(new Date(NOW.getTime() + 0.5 * DAY));
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('touches nothing when the review named no rule', async () => {
    const { repo } = await run([card('atom-far', 12)], []);
    expect(repo.findByUserAndContent).not.toHaveBeenCalled();
    expect(repo.savePulledDue).not.toHaveBeenCalled();
  });
});
