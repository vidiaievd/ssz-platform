import { NotificationsService } from '../../../src/modules/notifications/notifications.service.js';
import { NotificationsRepository } from '../../../src/modules/notifications/notifications.repository.js';
import { EmailService } from '../../../src/infrastructure/email/email.service.js';

const makeRepo = (): jest.Mocked<NotificationsRepository> => ({
  create: jest.fn(),
  findById: jest.fn(),
  update: jest.fn(),
  incrementAttempts: jest.fn(),
} as any);

const makeEmail = (): jest.Mocked<Pick<EmailService, 'send'>> => ({
  send: jest.fn(),
});

const baseNotification = (overrides: object = {}) => ({
  id: 'notif-1',
  attempts: 1,
  maxAttempts: 3,
  status: 'SENDING',
  ...overrides,
});

describe('NotificationsService', () => {
  let service: NotificationsService;
  let repo: jest.Mocked<NotificationsRepository>;
  let email: jest.Mocked<Pick<EmailService, 'send'>>;

  beforeEach(() => {
    repo = makeRepo();
    email = makeEmail();
    service = new NotificationsService(repo as any, email as any);
  });

  describe('sendWelcomeEmail', () => {
    it('creates notification, sets SENDING, sends email, marks SENT', async () => {
      repo.create.mockResolvedValue(baseNotification() as any);
      repo.update.mockResolvedValue({} as any);
      repo.incrementAttempts.mockResolvedValue({} as any);
      email.send.mockResolvedValue(undefined as any);

      await service.sendWelcomeEmail({ recipientId: 'user-1', email: 'user@example.com' });

      expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
        type: 'WELCOME_EMAIL',
        channel: 'EMAIL',
        recipientId: 'user-1',
        recipientEmail: 'user@example.com',
        templateKey: 'welcome',
      }));
      expect(repo.update).toHaveBeenCalledWith('notif-1', { status: 'SENDING' });
      expect(repo.incrementAttempts).toHaveBeenCalledWith('notif-1');
      expect(email.send).toHaveBeenCalledWith(expect.objectContaining({
        to: 'user@example.com',
        subject: 'Welcome to Voxamica',
      }));
      expect(repo.update).toHaveBeenCalledWith('notif-1', expect.objectContaining({
        status: 'SENT',
        sentAt: expect.any(Date),
        lastError: null,
      }));
    });
  });

  describe('sendEmailVerification', () => {
    it('creates notification with correct template data and sends email', async () => {
      repo.create.mockResolvedValue(baseNotification() as any);
      repo.update.mockResolvedValue({} as any);
      repo.incrementAttempts.mockResolvedValue({} as any);
      email.send.mockResolvedValue(undefined as any);

      await service.sendEmailVerification({
        recipientId: 'user-2',
        email: 'verify@example.com',
        verificationUrl: 'https://example.com/verify?token=abc',
        expiresInMinutes: 60,
      });

      expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
        type: 'EMAIL_VERIFICATION',
        templateKey: 'email-verification',
        templateData: expect.objectContaining({
          verificationUrl: 'https://example.com/verify?token=abc',
          expiresInMinutes: 60,
        }),
      }));
      expect(email.send).toHaveBeenCalledWith(expect.objectContaining({
        to: 'verify@example.com',
        subject: 'Voxamica: Confirm your email address',
      }));
    });

    it('sends the code in the letter but never keeps it in the log', async () => {
      repo.create.mockResolvedValue(baseNotification() as any);
      repo.update.mockResolvedValue({} as any);
      repo.incrementAttempts.mockResolvedValue({} as any);
      email.send.mockResolvedValue(undefined as any);

      await service.sendEmailVerification({
        recipientId: 'user-2',
        email: 'verify@example.com',
        verificationUrl: 'https://example.com/verify?token=abc',
        expiresInMinutes: 1440,
        code: '654321',
        codeExpiresInMinutes: 30,
        locale: 'nb',
      });

      const created = repo.create.mock.calls[0][0];
      expect(JSON.stringify(created)).not.toContain('654321');
      expect(created.templateData).toEqual(expect.objectContaining({ withCode: true, locale: 'nb' }));
      expect(email.send).toHaveBeenCalledWith(expect.objectContaining({
        subject: 'Voxamica: Bekreft e-postadressen din',
        text: expect.stringContaining('654321'),
      }));
    });

    it('names the brand from configuration', async () => {
      repo.create.mockResolvedValue(baseNotification() as any);
      repo.update.mockResolvedValue({} as any);
      repo.incrementAttempts.mockResolvedValue({} as any);
      email.send.mockResolvedValue(undefined as any);
      const config = { get: jest.fn().mockReturnValue({ brandName: 'VoxOrd' }) };
      const branded = new NotificationsService(repo as any, email as any, config as any);

      await branded.sendWelcomeEmail({ recipientId: 'u', email: 'a@b.c', locale: 'en' });

      expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ subject: 'Welcome to VoxOrd' }));
    });
  });

  describe('sendPasswordReset', () => {
    it('creates notification with correct template data and sends email', async () => {
      repo.create.mockResolvedValue(baseNotification() as any);
      repo.update.mockResolvedValue({} as any);
      repo.incrementAttempts.mockResolvedValue({} as any);
      email.send.mockResolvedValue(undefined as any);

      await service.sendPasswordReset({
        recipientId: 'user-3',
        email: 'reset@example.com',
        resetUrl: 'https://example.com/reset?token=xyz',
        expiresInMinutes: 30,
      });

      expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
        type: 'PASSWORD_RESET',
        templateKey: 'password-reset',
        templateData: expect.objectContaining({
          resetUrl: 'https://example.com/reset?token=xyz',
          expiresInMinutes: 30,
        }),
      }));
      expect(email.send).toHaveBeenCalledWith(expect.objectContaining({
        subject: 'Reset your password',
      }));
    });
  });

  describe('failure handling', () => {
    it('marks FAILED when attempts < maxAttempts', async () => {
      repo.create.mockResolvedValue(baseNotification({ attempts: 1, maxAttempts: 3 }) as any);
      repo.update.mockResolvedValue({} as any);
      repo.incrementAttempts.mockResolvedValue({} as any);
      repo.findById.mockResolvedValue(baseNotification({ attempts: 1, maxAttempts: 3 }) as any);
      email.send.mockRejectedValue(new Error('SMTP timeout'));

      await expect(
        service.sendWelcomeEmail({ recipientId: 'user-1', email: 'user@example.com' }),
      ).rejects.toThrow('SMTP timeout');

      expect(repo.update).toHaveBeenCalledWith('notif-1', expect.objectContaining({
        status: 'FAILED',
        lastError: 'SMTP timeout',
      }));
    });

    it('marks PERMANENTLY_FAILED when attempts >= maxAttempts', async () => {
      repo.create.mockResolvedValue(baseNotification({ attempts: 3, maxAttempts: 3 }) as any);
      repo.update.mockResolvedValue({} as any);
      repo.incrementAttempts.mockResolvedValue({} as any);
      repo.findById.mockResolvedValue(baseNotification({ attempts: 3, maxAttempts: 3 }) as any);
      email.send.mockRejectedValue(new Error('Connection refused'));

      await expect(
        service.sendWelcomeEmail({ recipientId: 'user-1', email: 'user@example.com' }),
      ).rejects.toThrow('Connection refused');

      expect(repo.update).toHaveBeenCalledWith('notif-1', expect.objectContaining({
        status: 'PERMANENTLY_FAILED',
        lastError: 'Connection refused',
      }));
    });
  });
});
