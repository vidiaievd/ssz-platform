import { jest } from '@jest/globals';
import { EraseDeletedUserCommand } from '../../../../src/modules/user-erasure/application/commands/erase-deleted-user.command.js';
import { EraseDeletedUserHandler } from '../../../../src/modules/user-erasure/application/commands/erase-deleted-user.handler.js';

type Publish = (eventType: string, payload: unknown) => Promise<void>;

const erased = { enrollments: 1, assignments: 0, progress: 4, srsCards: 9, canDo: 0, atomFlags: 0 };

function make(publish: Publish) {
  const eraser = { erase: jest.fn<() => Promise<typeof erased>>().mockResolvedValue(erased) };
  const events = { publish: jest.fn<Publish>(publish) };
  return { handler: new EraseDeletedUserHandler(eraser as never, events as never), events };
}

describe('EraseDeletedUserHandler — erasure report (plan 96, step 16)', () => {
  it('reports what went under learning, by table', async () => {
    const { handler, events } = make(async () => undefined);
    await handler.execute(new EraseDeletedUserCommand('u1'));
    expect(events.publish).toHaveBeenCalledWith(
      'ops.user.erased',
      expect.objectContaining({
        service: 'learning',
        userId: 'u1',
        outcome: 'erased',
        counts: { enrollments: 1, user_progress: 4, srs_review_cards: 9 },
      }),
    );
  });

  it('a failed report does not fail the erase', async () => {
    const { handler } = make(async () => {
      throw new Error('outbox down');
    });
    await expect(handler.execute(new EraseDeletedUserCommand('u1'))).resolves.toBe(erased);
  });
});
