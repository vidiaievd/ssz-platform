// The package exports only an ESM entry, which this CommonJS jest cannot resolve; the operations
// contract has no imports of its own, so its source stands in for the package.
jest.mock(
  '@ssz/contracts',
  () =>
    jest.requireActual(
      '../../../../../../../../packages/contracts/src/events/operations/index.ts',
    ),
  { virtual: true },
);

import { EraseDeletedUserCommand } from './erase-deleted-user.command.js';
import { EraseDeletedUserHandler } from './erase-deleted-user.handler.js';

const erased = { words: 5, personalLists: 1, entitlements: 0, sharesReceived: 0, authoredLeft: 2 };

function make(publish: jest.Mock) {
  const eraser = { erase: jest.fn().mockResolvedValue(erased) };
  return new EraseDeletedUserHandler(eraser as never, { publish } as never);
}

describe('EraseDeletedUserHandler — erasure report (plan 96, step 16)', () => {
  it('reports what went under content; authored items left in place are not counted', async () => {
    const publish = jest.fn().mockResolvedValue(undefined);
    await make(publish).execute(new EraseDeletedUserCommand('u1'));
    expect(publish).toHaveBeenCalledWith(
      'ops.user.erased',
      expect.objectContaining({
        service: 'content',
        userId: 'u1',
        outcome: 'erased',
        counts: { personal_vocabulary_entries: 5, personal_vocabulary_lists: 1 },
      }),
    );
  });

  it('a failed report does not fail the erase', async () => {
    const publish = jest.fn().mockRejectedValue(new Error('outbox down'));
    await expect(make(publish).execute(new EraseDeletedUserCommand('u1'))).resolves.toBe(erased);
  });
});
