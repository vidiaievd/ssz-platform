import type { Result } from '../../../../shared/kernel/result.js';
import type { SignedLink } from '../ports/archive-store.port.js';

/**
 * A one-hour link to the user's archive (`assetId` null) or to a file the archive lists (plan 96, Q3): the
 * archive's own link is permanent, this signs a media URL on each open.
 */
export class SignDataExportLinkQuery {
  constructor(
    public readonly userId: string,
    public readonly exportId: string,
    public readonly assetId: string | null,
  ) {}
}

/**
 * - `NOT_FOUND` — no such request of this user, or a file the archive does not list;
 * - `NOT_READY` — still being collected, or failed;
 * - `EXPIRED` — its days are over;
 * - `FILE_GONE` — media no longer has the file (the learner deleted the recording meanwhile).
 */
export type SignDataExportLinkError = 'NOT_FOUND' | 'NOT_READY' | 'EXPIRED' | 'FILE_GONE';

export type SignDataExportLinkResult = Result<SignedLink, SignDataExportLinkError>;
