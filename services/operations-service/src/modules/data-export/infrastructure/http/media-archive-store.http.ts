import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../../config/configuration.js';
import type { IArchiveStore, SignedLink, StoredArchive } from '../../application/ports/archive-store.port.js';

const TIMEOUT_MS = 30_000;

/**
 * media-service's internal routes: `internal/media/data-exports` keeps the zip, `internal/media/assets/playback`
 * signs any file for its `PRESIGNED_DOWNLOAD_TTL_SECONDS` (one hour), `…/:assetId/discard` deletes one.
 */
@Injectable()
export class MediaArchiveStoreHttp implements IArchiveStore {
  constructor(private readonly config: ConfigService<AppConfig>) {}

  private base(): string {
    const url = this.config.get<AppConfig['dataExport']>('dataExport')!.serviceUrls.media;
    if (!url) throw new Error('MEDIA_SERVICE_URL is not configured');
    return `${url.replace(/\/+$/, '')}/api/v1/internal/media`;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { 'x-internal-token': this.config.get<string>('internalServiceToken') ?? '', ...extra };
  }

  async store(userId: string, exportId: string, filename: string, zip: Buffer): Promise<StoredArchive> {
    const url = new URL(`${this.base()}/data-exports`);
    url.search = new URLSearchParams({ ownerId: userId, exportId, filename }).toString();
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers({ 'content-type': 'application/zip' }),
      body: new Uint8Array(zip),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`media data-exports: HTTP ${res.status}`);
    const body = (await res.json()) as { assetId?: unknown; sizeBytes?: unknown };
    if (typeof body.assetId !== 'string' || typeof body.sizeBytes !== 'number') {
      throw new Error('media data-exports: unexpected answer');
    }
    return { assetId: body.assetId, sizeBytes: body.sizeBytes };
  }

  async sign(assetId: string): Promise<SignedLink | null> {
    const res = await fetch(`${this.base()}/assets/playback`, {
      method: 'POST',
      headers: this.headers({ 'content-type': 'application/json' }),
      body: JSON.stringify({ ids: [assetId] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`media playback: HTTP ${res.status}`);
    const items = (await res.json()) as Array<{ id: string; url: string; expiresAt: string }>;
    // Left out of the answer = not in storage any more (deleted, refused, past its end).
    const item = Array.isArray(items) ? items.find((i) => i.id === assetId) : undefined;
    return item ? { url: item.url, expiresAt: item.expiresAt } : null;
  }

  async discard(assetId: string, ownerId: string): Promise<void> {
    const res = await fetch(`${this.base()}/assets/${encodeURIComponent(assetId)}/discard`, {
      method: 'POST',
      headers: this.headers({ 'content-type': 'application/json' }),
      body: JSON.stringify({ ownerId }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // 404: media's own erasure already took it.
    if (!res.ok && res.status !== 404) throw new Error(`media discard: HTTP ${res.status}`);
  }
}
