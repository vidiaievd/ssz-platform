import { jest } from '@jest/globals';
import { LearnerCardPrismaReader } from '../../../../src/modules/learner-profile/infrastructure/learner-card.prisma.reader.js';

describe('LearnerCardPrismaReader (plan 105)', () => {
  it('leaves out cards a merge hid, keeps suspended ones, and splits rules from words', async () => {
    const facts = { stability: 1, lastReviewedAt: null, lastRecalledAt: null, lastRecallMissedAt: null };
    const findMany = jest.fn(async (_args: any) => [
      { contentType: 'GRAMMAR_ATOM', contentId: 'nb:a', ...facts },
      { contentType: 'VOCABULARY_WORD', contentId: 'w1', ...facts },
    ]);

    const cards = await new LearnerCardPrismaReader({ srsReviewCard: { findMany } } as never).cardsOf('u1');

    const { where } = findMany.mock.calls[0][0];
    expect(where).toMatchObject({ userId: 'u1', mergedInto: null });
    expect(where).not.toHaveProperty('state');
    expect(cards).toEqual({
      rules: [{ contentId: 'nb:a', ...facts }],
      words: [{ contentId: 'w1', ...facts }],
    });
  });
});
