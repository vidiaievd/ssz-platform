import { DataExportReadyHandler } from '../../../src/modules/notifications/handlers/data-export-ready.handler.js';
import type { MessageMeta } from '../../../src/infrastructure/messaging/message-handler.interface.js';

const meta: MessageMeta = { eventId: 'e-1', eventType: 'ops.data_export.ready', occurredAt: '', source: 'operations-service' };
const payload = { exportId: 'exp-1', userId: 'u-1', expiresAt: '2026-12-09T10:00:00.000Z' };

describe('DataExportReadyHandler (plan 96, step 15)', () => {
  function make(contact: unknown) {
    const notifications = { sendDataExportReadyEmail: jest.fn().mockResolvedValue(undefined) };
    const contacts = { contactOf: jest.fn().mockResolvedValue(contact) };
    const config = { get: () => ({ baseUrl: 'https://app.test/' }) };
    return { handler: new DataExportReadyHandler(notifications as never, contacts as never, config as never), notifications, contacts };
  }

  it('listens to ops.data_export.ready', () => {
    expect(make(null).handler.routingKey).toBe('ops.data_export.ready');
  });

  it("writes to the learner in their language, linking the web's Security screen", async () => {
    const m = make({ userId: 'u-1', email: 'l@x.test', displayName: 'L', uiLocale: 'nb-NO' });

    await m.handler.handle(payload, meta);

    expect(m.contacts.contactOf).toHaveBeenCalledWith('u-1');
    expect(m.notifications.sendDataExportReadyEmail).toHaveBeenCalledWith({
      userId: 'u-1',
      email: 'l@x.test',
      locale: 'nb-NO',
      exportId: 'exp-1',
      expiresAt: payload.expiresAt,
      screenUrl: 'https://app.test/nb/account/security',
    });
  });

  it('an unknown language opens the English screen', async () => {
    const m = make({ userId: 'u-1', email: 'l@x.test', displayName: null, uiLocale: null });
    await m.handler.handle(payload, meta);
    expect(m.notifications.sendDataExportReadyEmail.mock.calls[0]![0].screenUrl).toBe('https://app.test/en/account/security');
  });

  it('no address (account gone) → no letter, no error', async () => {
    const m = make(null);
    await expect(m.handler.handle(payload, meta)).resolves.toBeUndefined();
    expect(m.notifications.sendDataExportReadyEmail).not.toHaveBeenCalled();
  });
});
