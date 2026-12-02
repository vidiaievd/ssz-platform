import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  USER_DATA_SERVICES,
  type DataExportReadyPayload,
  type UserDataExportSection,
  type UserDataService,
} from '@ssz/contracts';
import { zip } from '../../../../shared/kernel/zip.js';
import { archiveExpiresAt, archiveFilename, type DataExport } from '../../domain/data-export.js';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import { ARCHIVE_STORE, type IArchiveStore } from '../ports/archive-store.port.js';
import { USER_DATA_SOURCE, type IUserDataSource } from '../ports/user-data-source.port.js';
import { archiveEntries, collectLinks } from './archive-content.js';

export const DATA_EXPORT_SETTINGS = Symbol('DATA_EXPORT_SETTINGS');

export interface DataExportSettings {
  /**
   * Where a file link in the archive points: the web app's route that signs it with the reader's own session
   * (`<base>/api/security/data-export/<exportId>/files/<assetId>`).
   */
  linkBaseUrl: string;
}

/** Services that also keep rows by address (letters and invitations sent before the account existed). */
const BY_EMAIL: ReadonlySet<UserDataService> = new Set(['notification', 'organization']);

export type CollectOutcome = 'ready' | 'failed' | 'cancelled';

function readEmail(auth: UserDataExportSection): string | null {
  const account = auth.sections['account']?.[0] as { email?: unknown } | undefined;
  return typeof account?.email === 'string' && account.email ? account.email : null;
}

/**
 * Builds one learner's archive (plan 96, step 15): asks every service in `USER_DATA_SERVICES` for its
 * section, zips README + one JSON per service + the file links, stores it in media and marks the request
 * ready together with `ops.data_export.ready`.
 *
 * auth is asked first — its account row gives the address notification and organization look letters and
 * invitations up by; the other eleven are asked at once. Each section gets one retry. A section that still
 * does not come fails the whole request: a partial archive would look complete to its reader.
 */
@Injectable()
export class DataExportCollector {
  private readonly logger = new Logger(DataExportCollector.name);

  constructor(
    @Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository,
    @Inject(USER_DATA_SOURCE) private readonly source: IUserDataSource,
    @Inject(ARCHIVE_STORE) private readonly store: IArchiveStore,
    @Inject(DATA_EXPORT_SETTINGS) private readonly settings: DataExportSettings,
  ) {}

  async collect(request: DataExport, now: () => Date = () => new Date()): Promise<CollectOutcome> {
    const { id, userId } = request;
    const missing: UserDataService[] = [];

    const auth = await this.fetchWithRetry('auth', userId, null);
    if (!auth) return this.fail(id, { reason: 'sections_missing', services: ['auth'] }, now());
    const email = readEmail(auth);

    const others = USER_DATA_SERVICES.filter((s) => s !== 'auth');
    const answers = await Promise.all(
      others.map((service) => this.fetchWithRetry(service, userId, BY_EMAIL.has(service) ? email : null)),
    );
    const byService = new Map<UserDataService, UserDataExportSection>([['auth', auth]]);
    others.forEach((service, i) => {
      const section = answers[i];
      if (section) byService.set(service, section);
      else missing.push(service);
    });
    if (missing.length > 0) return this.fail(id, { reason: 'sections_missing', services: missing }, now());

    const sections = USER_DATA_SERVICES.map((s) => byService.get(s)!);
    const generatedAt = now();
    const expiresAt = archiveExpiresAt(generatedAt);
    const base = this.settings.linkBaseUrl.replace(/\/+$/, '');
    const links = collectLinks(sections, (assetId) => `${base}/api/security/data-export/${id}/files/${assetId}`);
    const archive = zip(archiveEntries({ exportId: id, userId, generatedAt, expiresAt, sections, links }), generatedAt);

    let stored: { assetId: string; sizeBytes: number };
    try {
      stored = await this.store.store(userId, id, archiveFilename(generatedAt), archive);
    } catch (err) {
      this.logger.error(`export ${id}: archive not stored: ${err instanceof Error ? err.message : String(err)}`);
      return this.fail(id, { reason: 'archive_not_stored' }, now());
    }

    const event: DataExportReadyPayload = { exportId: id, userId, expiresAt: expiresAt.toISOString() };
    const marked = await this.exports.markReady(
      id,
      {
        archiveAssetId: stored.assetId,
        sizeBytes: stored.sizeBytes,
        fileAssetIds: links.map((l) => l.assetId),
        finishedAt: generatedAt,
        expiresAt,
      },
      event,
    );
    if (!marked) {
      // The account went while we were collecting: nobody may have this archive any more.
      this.logger.warn(`export ${id}: request gone before it was ready; archive ${stored.assetId} discarded`);
      await this.store.discard(stored.assetId, userId).catch((err: unknown) =>
        this.logger.error(`export ${id}: could not discard ${stored.assetId}: ${err instanceof Error ? err.message : String(err)}`),
      );
      return 'cancelled';
    }
    this.logger.log(`export ${id} ready: ${archive.length} bytes, ${links.length} file link(s)`);
    return 'ready';
  }

  private async fetchWithRetry(
    service: UserDataService,
    userId: string,
    email: string | null,
  ): Promise<UserDataExportSection | null> {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const section = await this.source.fetch(service, userId, email);
        if (section.service !== service || section.userId !== userId) {
          throw new Error(`answered for ${section.service}/${section.userId}`);
        }
        return section;
      } catch (err) {
        this.logger.warn(
          `export section ${service} for ${userId}, try ${attempt}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return null;
  }

  private async fail(
    id: string,
    failure: Parameters<IDataExportRepository['markFailed']>[1],
    at: Date,
  ): Promise<CollectOutcome> {
    const marked = await this.exports.markFailed(id, failure, at);
    this.logger.warn(`export ${id} failed: ${failure.reason}${failure.services ? ` (${failure.services.join(', ')})` : ''}`);
    return marked ? 'failed' : 'cancelled';
  }
}
