import { userDataExportSection, type UserDataExportSection } from '@ssz/contracts';
import type { NotificationsRepository } from './notifications.repository.js';

type Read = Awaited<ReturnType<NotificationsRepository['readUser']>>;

/**
 * A letter's data stays in the export except its links: a verification, password-reset or
 * invitation link carries a token that may still work. Any key ending in `url` and any key naming a
 * token goes.
 */
export function withoutLinks(data: unknown): unknown {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  return Object.fromEntries(
    Object.entries(data as Record<string, unknown>).filter(([key]) => !/url$|token/i.test(key)),
  );
}

/**
 * notification's section (plan 96, step 13): the feed and e-mail log as the user saw it, and when the
 * reminder jobs last wrote to them. Delivery bookkeeping (tries, last error) and row ids are left out.
 */
export function notificationExportSection(userId: string, read: Read, now = new Date()): UserDataExportSection {
  return userDataExportSection(
    'notification',
    userId,
    {
      sections: {
        notifications: read.notifications.map((n) => ({
          type: n.type,
          channel: n.channel,
          recipientEmail: n.recipientEmail,
          subject: n.subject,
          templateKey: n.templateKey,
          templateData: withoutLinks(n.templateData),
          status: n.status,
          isRead: n.isRead,
          readAt: n.readAt,
          archivedAt: n.archivedAt,
          sentAt: n.sentAt,
          createdAt: n.createdAt,
        })),
        reviewDigest: read.digest.map((d) => ({
          lastSentAt: d.lastSentAt,
          lastMaxSubmittedAt: d.lastMaxSubmittedAt,
          lastEscalatedAt: d.lastEscalatedAt,
        })),
        lessonReminders: read.lessonReminders.map((r) => ({ sessionId: r.sessionId, sentAt: r.sentAt })),
        reviewTermWarnings: read.reviewTermWarnings.map((w) => ({ attemptId: w.attemptId, sentAt: w.sentAt })),
      },
      assets: [],
    },
    now,
  );
}
