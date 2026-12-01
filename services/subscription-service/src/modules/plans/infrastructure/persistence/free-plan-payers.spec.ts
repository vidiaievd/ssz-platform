import { jest } from '@jest/globals';
import { touchFreePlanPayers } from './free-plan-payers.js';

// Plan 91, 1.8-1: a new free-plan version reaches the payers that read it.
describe('touchFreePlanPayers', () => {
  const now = new Date('2026-12-01T12:00:00Z');

  function fakeTx(count = 3) {
    const updateMany = jest.fn(async (_args: unknown) => ({ count }));
    return { tx: { billingAccount: { updateMany } } as never, updateMany };
  }

  it.each([
    ['free_individual', 'user'],
    ['free_workspace', 'workspace'],
  ])('%s: bumps the revision of %s accounts without a current subscription', async (code, type) => {
    const { tx, updateMany } = fakeTx();

    await expect(touchFreePlanPayers(tx, code, now)).resolves.toBe(3);

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        type,
        subscriptions: {
          none: { status: { in: ['trial', 'active'] }, OR: [{ periodEnd: null }, { periodEnd: { gt: now } }] },
        },
      },
      data: { revision: { increment: 1 } },
    });
  });

  it('any other plan touches nobody: its subscribers stay on their version', async () => {
    const { tx, updateMany } = fakeTx();

    await expect(touchFreePlanPayers(tx, 'student_plus', now)).resolves.toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });
});
