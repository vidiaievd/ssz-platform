import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { Result } from '../../../../shared/kernel/result.js';
import { archiveAccess } from '../../domain/data-export.js';
import { DATA_EXPORT_REPOSITORY, type IDataExportRepository } from '../../domain/data-export.repository.js';
import { ARCHIVE_STORE, type IArchiveStore, type SignedLink } from '../ports/archive-store.port.js';
import {
  SignDataExportLinkQuery,
  type SignDataExportLinkError,
  type SignDataExportLinkResult,
} from './sign-data-export-link.query.js';

@QueryHandler(SignDataExportLinkQuery)
export class SignDataExportLinkHandler implements IQueryHandler<SignDataExportLinkQuery, SignDataExportLinkResult> {
  constructor(
    @Inject(DATA_EXPORT_REPOSITORY) private readonly exports: IDataExportRepository,
    @Inject(ARCHIVE_STORE) private readonly store: IArchiveStore,
  ) {}

  async execute(query: SignDataExportLinkQuery): Promise<SignDataExportLinkResult> {
    const fail = (e: SignDataExportLinkError) => Result.fail<SignedLink, SignDataExportLinkError>(e);

    const request = await this.exports.findById(query.exportId);
    // Another user's request reads exactly like a missing one.
    if (!request || request.userId !== query.userId) return fail('NOT_FOUND');

    const access = archiveAccess(request, new Date());
    if (access === 'not_ready') return fail('NOT_READY');
    if (access === 'expired') return fail('EXPIRED');

    const assetId = query.assetId ?? request.archiveAssetId;
    if (!assetId) return fail('NOT_READY');
    if (query.assetId !== null && !request.fileAssetIds.includes(query.assetId)) return fail('NOT_FOUND');

    const signed = await this.store.sign(assetId);
    return signed ? Result.ok(signed) : fail(query.assetId === null ? 'EXPIRED' : 'FILE_GONE');
  }
}
