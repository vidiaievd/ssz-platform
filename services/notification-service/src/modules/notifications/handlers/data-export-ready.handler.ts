import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OPS_EVENT_TYPES, type DataExportReadyPayload } from '@ssz/contracts';
import type { AppConfig } from '../../../config/configuration.js';
import { pickEmailLocale } from '../../../infrastructure/email/templates/email-locale.js';
import type { IMessageHandler, MessageMeta } from '../../../infrastructure/messaging/message-handler.interface.js';
import { NotificationsService } from '../notifications.service.js';
import { OwnerContactClient } from '../schedules/clients/owner-contact.client.js';

/**
 * `ops.data_export.ready` (plan 96, step 15): tells the learner their archive is ready. The letter links the
 * web «Security» screen in the learner's language, never the archive — a download takes a signed-in session.
 * No address (the account went meanwhile) → no letter; a profile outage throws and the event is retried once.
 */
@Injectable()
export class DataExportReadyHandler implements IMessageHandler<DataExportReadyPayload> {
  readonly routingKey = OPS_EVENT_TYPES.DATA_EXPORT_READY;
  private readonly logger = new Logger(DataExportReadyHandler.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly contacts: OwnerContactClient,
    private readonly config: ConfigService<AppConfig>,
  ) {}

  async handle(payload: DataExportReadyPayload, meta: MessageMeta): Promise<void> {
    const contact = await this.contacts.contactOf(payload.userId);
    if (!contact) {
      this.logger.warn(`No address for user=${payload.userId}; data export letter skipped [${meta.eventId}]`);
      return;
    }

    // The web's locales are the letter's four, so one pick serves both.
    const locale = pickEmailLocale(contact.uiLocale);
    const base = (this.config.get<AppConfig['app']>('app')?.baseUrl ?? '').replace(/\/+$/, '');
    await this.notifications.sendDataExportReadyEmail({
      userId: payload.userId,
      email: contact.email,
      locale: contact.uiLocale,
      exportId: payload.exportId,
      expiresAt: payload.expiresAt,
      screenUrl: `${base}/${locale}/account/security`,
    });
  }
}
