import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../config/configuration.js';
import { EmailService } from '../../infrastructure/email/email.service.js';
import { NotificationsRepository } from './notifications.repository.js';
import { welcomeTemplate } from '../../infrastructure/email/templates/welcome.template.js';
import { emailVerificationTemplate } from '../../infrastructure/email/templates/email-verification.template.js';
import { passwordResetTemplate } from '../../infrastructure/email/templates/password-reset.template.js';
import { schoolInvitationTemplate } from '../../infrastructure/email/templates/school-invitation.template.js';
import { tutoringInvitationTemplate } from '../../infrastructure/email/templates/tutoring-invitation.template.js';
import { schoolLifecycleTemplate, type SchoolLifecycleTemplateData } from '../../infrastructure/email/templates/school-lifecycle.template.js';
import { dataExportReadyTemplate } from '../../infrastructure/email/templates/data-export-ready.template.js';
import type { NotificationType, NotificationChannel } from '../../../generated/prisma/enums.js';

export interface SendWelcomeEmailInput {
  recipientId: string;
  email: string;
  /** Language chosen at registration (plan 97); `null` / absent = English. */
  locale?: string | null;
  roles?: string[];
}

export interface SendEmailVerificationInput {
  recipientId: string;
  email: string;
  verificationUrl: string;
  expiresInMinutes: number;
  /** Six-digit code (plan 97, step 4); `null` = the letter carries the link alone. */
  code?: string | null;
  codeExpiresInMinutes?: number | null;
  locale?: string | null;
}

export interface SendPasswordResetInput {
  recipientId: string;
  email: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface SendSchoolInvitationInput {
  invitationId: string;
  email: string;
  schoolName: string;
  inviterName: string;
  invitationUrl: string;
  role: string;
  expiresAt: string;
  /** Present when the invitee already has an account (kind=onboard_existing). Used for proper recipient tracking. */
  recipientUserId?: string;
  /** Language of the letter (`InvitationLocaleResolver`); `null` = English. */
  locale?: string | null;
}

export interface SendTutoringInvitationInput {
  invitationId: string;
  email: string;
  tutorName: string;
  invitationUrl: string;
  expiresAt: string;
  /** Language of the letter (`InvitationLocaleResolver`); `null` = English. */
  locale?: string | null;
}

export interface SendSchoolLifecycleEmailInput extends SchoolLifecycleTemplateData {
  ownerId: string;
  email: string;
  schoolId: string;
}

export interface SendDataExportReadyEmailInput {
  userId: string;
  email: string;
  locale: string | null;
  exportId: string;
  expiresAt: string;
  screenUrl: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly repo: NotificationsRepository,
    private readonly email: EmailService,
    @Optional() private readonly config?: ConfigService<AppConfig>,
  ) {}

  private get brand(): string {
    return this.config?.get('email', { infer: true })?.brandName ?? 'Voxamica';
  }

  async sendWelcomeEmail(input: SendWelcomeEmailInput): Promise<void> {
    const template = welcomeTemplate({ email: input.email, locale: input.locale, roles: input.roles, brand: this.brand });

    const notification = await this.repo.create({
      type: 'WELCOME_EMAIL' as NotificationType,
      channel: 'EMAIL' as NotificationChannel,
      recipientId: input.recipientId,
      recipientEmail: input.email,
      subject: template.subject,
      templateKey: 'welcome',
      templateData: { email: input.email, locale: input.locale ?? null },
    });

    await this.sendEmail(notification.id, input.email, template);
  }

  async sendEmailVerification(input: SendEmailVerificationInput): Promise<void> {
    const template = emailVerificationTemplate({
      email: input.email,
      verificationUrl: input.verificationUrl,
      expiresInMinutes: input.expiresInMinutes,
      code: input.code,
      codeExpiresInMinutes: input.codeExpiresInMinutes,
      locale: input.locale,
      brand: this.brand,
    });

    const notification = await this.repo.create({
      type: 'EMAIL_VERIFICATION' as NotificationType,
      channel: 'EMAIL' as NotificationChannel,
      recipientId: input.recipientId,
      recipientEmail: input.email,
      subject: template.subject,
      templateKey: 'email-verification',
      templateData: {
        email: input.email,
        verificationUrl: input.verificationUrl,
        expiresInMinutes: input.expiresInMinutes,
        // The code itself is a secret for its 30 minutes: the log keeps only that one was sent.
        withCode: Boolean(input.code),
        locale: input.locale ?? null,
      },
    });

    await this.sendEmail(notification.id, input.email, template);
  }

  async sendPasswordReset(input: SendPasswordResetInput): Promise<void> {
    const template = passwordResetTemplate({
      email: input.email,
      resetUrl: input.resetUrl,
      expiresInMinutes: input.expiresInMinutes,
    });

    const notification = await this.repo.create({
      type: 'PASSWORD_RESET' as NotificationType,
      channel: 'EMAIL' as NotificationChannel,
      recipientId: input.recipientId,
      recipientEmail: input.email,
      subject: template.subject,
      templateKey: 'password-reset',
      templateData: {
        email: input.email,
        resetUrl: input.resetUrl,
        expiresInMinutes: input.expiresInMinutes,
      },
    });

    await this.sendEmail(notification.id, input.email, template);
  }

  async sendSchoolInvitation(input: SendSchoolInvitationInput): Promise<void> {
    const template = schoolInvitationTemplate({
      schoolName: input.schoolName,
      invitationUrl: input.invitationUrl,
      role: input.role,
      expiresAt: input.expiresAt,
      locale: input.locale,
    });

    const notification = await this.repo.create({
      type: 'SCHOOL_INVITATION' as NotificationType,
      channel: 'EMAIL' as NotificationChannel,
      recipientId: input.recipientUserId ?? input.invitationId,
      recipientEmail: input.email,
      subject: template.subject,
      templateKey: 'school-invitation',
      templateData: {
        schoolName: input.schoolName,
        inviterName: input.inviterName,
        invitationUrl: input.invitationUrl,
        role: input.role,
        expiresAt: input.expiresAt,
        locale: input.locale ?? null,
      },
    });

    await this.sendEmail(notification.id, input.email, template);
  }

  async sendTutoringInvitation(input: SendTutoringInvitationInput): Promise<void> {
    const template = tutoringInvitationTemplate({
      tutorName: input.tutorName,
      invitationUrl: input.invitationUrl,
      expiresAt: input.expiresAt,
      locale: input.locale,
    });

    const notification = await this.repo.create({
      type: 'TUTORING_INVITATION' as NotificationType,
      channel: 'EMAIL' as NotificationChannel,
      recipientId: input.invitationId,
      recipientEmail: input.email,
      subject: template.subject,
      templateKey: 'tutoring-invitation',
      templateData: {
        tutorName: input.tutorName,
        invitationUrl: input.invitationUrl,
        expiresAt: input.expiresAt,
        locale: input.locale ?? null,
      },
    });

    await this.sendEmail(notification.id, input.email, template);
  }

  /** A letter to a school's owner about its status (plan 90, phase 5, step 9). Stored as `GENERAL`. */
  async sendSchoolLifecycleEmail(input: SendSchoolLifecycleEmailInput): Promise<void> {
    const template = schoolLifecycleTemplate(input);

    const notification = await this.repo.create({
      type: 'GENERAL' as NotificationType,
      channel: 'EMAIL' as NotificationChannel,
      recipientId: input.ownerId,
      recipientEmail: input.email,
      subject: template.subject,
      templateKey: `school-lifecycle-${input.letter}`,
      templateData: {
        schoolId: input.schoolId,
        schoolName: input.schoolName,
        letter: input.letter,
        closesAt: input.closesAt ?? null,
        purgeAt: input.purgeAt ?? null,
        daysLeft: input.daysLeft ?? null,
      },
    });

    await this.sendEmail(notification.id, input.email, template);
  }

  /**
   * «Your data is ready» (plan 96, step 15). Stored as `GENERAL`; `templateData` keeps no link (the screen's
   * address is public anyway, and the export of this log drops `*Url` keys).
   */
  async sendDataExportReadyEmail(input: SendDataExportReadyEmailInput): Promise<void> {
    const template = dataExportReadyTemplate({ locale: input.locale, screenUrl: input.screenUrl, expiresAt: input.expiresAt });

    const notification = await this.repo.create({
      type: 'GENERAL' as NotificationType,
      channel: 'EMAIL' as NotificationChannel,
      recipientId: input.userId,
      recipientEmail: input.email,
      subject: template.subject,
      templateKey: 'data-export-ready',
      templateData: { exportId: input.exportId, expiresAt: input.expiresAt },
    });

    await this.sendEmail(notification.id, input.email, template);
  }

  private async sendEmail(
    notificationId: string,
    to: string,
    template: { subject: string; html: string; text: string },
  ): Promise<void> {
    await this.repo.update(notificationId, { status: 'SENDING' });
    await this.repo.incrementAttempts(notificationId);

    try {
      await this.email.send({ to, subject: template.subject, html: template.html, text: template.text });
      await this.repo.update(notificationId, { status: 'SENT', sentAt: new Date(), lastError: null });
      this.logger.log(`Notification [${notificationId}] sent to ${to}`);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(`Notification [${notificationId}] failed: ${errorMessage}`);

      const current = await this.repo.findById(notificationId);
      const isPermanentFailure = current && current.attempts >= current.maxAttempts;

      await this.repo.update(notificationId, {
        status: isPermanentFailure ? 'PERMANENTLY_FAILED' : 'FAILED',
        lastError: errorMessage,
      });

      throw err;
    }
  }
}
