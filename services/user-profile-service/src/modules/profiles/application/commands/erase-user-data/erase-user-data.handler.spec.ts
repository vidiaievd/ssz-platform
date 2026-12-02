import { EraseUserDataHandler } from './erase-user-data.handler.js';
import { EraseUserDataCommand } from './erase-user-data.command.js';

describe('EraseUserDataHandler — erasure report (plan 96, step 16)', () => {
  const eraser = { erase: jest.fn() };
  const events = { publish: jest.fn() };
  const handler = new EraseUserDataHandler(eraser as never, events as never);

  beforeEach(() => {
    eraser.erase.mockReset();
    events.publish.mockReset();
  });

  it('reports what went, under the service name and the table names', async () => {
    eraser.erase.mockResolvedValue({ profiles: 1, placementResults: 0, emailIndex: 1 });
    events.publish.mockResolvedValue(undefined);

    await handler.execute(new EraseUserDataCommand('u1'));

    const event = events.publish.mock.calls[0][0];
    expect(event).toMatchObject({
      eventType: 'ops.user.erased',
      service: 'user-profile',
      userId: 'u1',
      outcome: 'erased',
      counts: { profiles: 1, user_email_index: 1 },
    });
  });

  it('a replay that finds nothing says nothing_to_erase', async () => {
    eraser.erase.mockResolvedValue({ profiles: 0, placementResults: 0, emailIndex: 0 });
    events.publish.mockResolvedValue(undefined);
    await handler.execute(new EraseUserDataCommand('u1'));
    expect(events.publish.mock.calls[0][0]).toMatchObject({ outcome: 'nothing_to_erase', counts: {} });
  });

  it('a failed report does not fail the erase', async () => {
    eraser.erase.mockResolvedValue({ profiles: 1, placementResults: 0, emailIndex: 0 });
    events.publish.mockRejectedValue(new Error('broker down'));
    await expect(handler.execute(new EraseUserDataCommand('u1'))).resolves.toMatchObject({ profiles: 1 });
  });
});
