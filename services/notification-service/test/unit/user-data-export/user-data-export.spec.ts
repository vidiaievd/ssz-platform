import { notificationExportSection, withoutLinks } from '../../../src/modules/notifications/user-data-export.js';
import { UserDataExportController } from '../../../src/modules/notifications/controllers/user-data-export.controller.js';
import { NotificationsRepository } from '../../../src/modules/notifications/notifications.repository.js';
import { InternalAuthGuard } from '../../../src/common/guards/internal-auth.guard.js';

const at = new Date('2026-11-01T10:00:00Z');

function letter(overrides: Record<string, unknown> = {}) {
  return {
    id: 'n-1',
    type: 'EMAIL_VERIFICATION',
    channel: 'EMAIL',
    recipientId: 'u1',
    recipientEmail: 'ola@example.com',
    subject: 'Confirm',
    templateKey: 'email-verification',
    templateData: { email: 'ola@example.com', verificationUrl: 'https://x/verify?token=secret', expiresInMinutes: 60 },
    status: 'SENT',
    attempts: 1,
    maxAttempts: 3,
    lastError: 'smtp said no',
    isRead: false,
    readAt: null,
    archivedAt: null,
    sentAt: at,
    createdAt: at,
    updatedAt: at,
    ...overrides,
  };
}

const empty = { notifications: [], digest: [], lessonReminders: [], reviewTermWarnings: [] };

describe('withoutLinks', () => {
  it('drops links and tokens, keeps the rest', () => {
    expect(
      withoutLinks({ schoolName: 'Nordick', invitationUrl: 'u', resetURL: 'u', inviteToken: 't', role: 'student' }),
    ).toEqual({ schoolName: 'Nordick', role: 'student' });
    expect(withoutLinks(null)).toBeNull();
    expect(withoutLinks(['a'])).toEqual(['a']);
  });
});

describe('notificationExportSection', () => {
  it('answers empty sections for a user never seen', () => {
    const section = notificationExportSection('u1', empty, at);

    expect(section).toEqual({
      service: 'notification',
      formatVersion: expect.any(Number),
      userId: 'u1',
      generatedAt: at.toISOString(),
      sections: { notifications: [], reviewDigest: [], lessonReminders: [], reviewTermWarnings: [] },
      assets: [],
    });
  });

  it('keeps what the user was told, never a link that may still work or delivery bookkeeping', () => {
    const section = notificationExportSection(
      'u1',
      { ...empty, notifications: [letter() as never], lessonReminders: [{ sessionId: 's1', userId: 'u1', sentAt: at }] },
      at,
    );

    expect(section.sections.notifications).toEqual([
      expect.objectContaining({ subject: 'Confirm', templateData: { email: 'ola@example.com', expiresInMinutes: 60 } }),
    ]);
    expect(section.sections.lessonReminders).toEqual([{ sessionId: 's1', sentAt: at }]);
    const text = JSON.stringify(section);
    for (const hidden of ['token=secret', 'smtp said no', '"n-1"', 'maxAttempts']) expect(text).not.toContain(hidden);
  });
});

describe('UserDataExportController', () => {
  it('reads by the account and, when given, by the address', async () => {
    const repository = { readUser: jest.fn().mockResolvedValue(empty) } as unknown as NotificationsRepository;
    const controller = new UserDataExportController(repository);

    await controller.export('u1', ' ola@example.com ');
    await controller.export('u1', '');

    expect(repository.readUser).toHaveBeenNthCalledWith(1, 'u1', 'ola@example.com');
    expect(repository.readUser).toHaveBeenNthCalledWith(2, 'u1', null);
  });
});

describe('InternalAuthGuard', () => {
  const context = (token?: string) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ headers: token ? { 'x-internal-token': token } : {} }) }) }) as never;
  const guard = (expected: string | undefined) => new InternalAuthGuard({ get: () => expected } as never);

  it('lets the right token through', () => {
    expect(guard('t0k').canActivate(context('t0k'))).toBe(true);
  });

  it('refuses a wrong or missing token, and everyone when none is configured', () => {
    expect(() => guard('t0k').canActivate(context('other'))).toThrow('x-internal-token');
    expect(() => guard('t0k').canActivate(context())).toThrow();
    expect(() => guard(undefined).canActivate(context())).toThrow();
  });
});
