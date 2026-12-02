import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  USER_DATA_EXPORT_TOKEN_HEADER,
  userDataExportPath,
  type UserDataExportSection,
  type UserDataService,
} from '@ssz/contracts';
import type { AppConfig } from '../../../../config/configuration.js';
import type { IUserDataSource } from '../../application/ports/user-data-source.port.js';

/** Throws unless the answer looks like a section: the collector must never zip an error page. */
export function assertSection(body: unknown): asserts body is UserDataExportSection {
  const s = body as Partial<UserDataExportSection> | null;
  const ok =
    !!s &&
    typeof s.service === 'string' &&
    typeof s.userId === 'string' &&
    !!s.sections &&
    typeof s.sections === 'object' &&
    !Array.isArray(s.sections) &&
    Object.values(s.sections).every(Array.isArray) &&
    Array.isArray(s.assets);
  if (!ok) throw new Error('not an export section');
}

/**
 * `GET <service>/api/v1/internal/users/:userId/export` with the service's own token header (two services
 * read `x-service-token`). Every service shares `INTERNAL_SERVICE_TOKEN`.
 */
@Injectable()
export class UserDataSourceHttp implements IUserDataSource {
  constructor(private readonly config: ConfigService<AppConfig>) {}

  async fetch(service: UserDataService, userId: string, email: string | null): Promise<UserDataExportSection> {
    const settings = this.config.get<AppConfig['dataExport']>('dataExport')!;
    const base = settings.serviceUrls[service];
    if (!base) throw new Error(`no URL configured for ${service}`);

    const url = new URL(`${base.replace(/\/+$/, '')}/api/v1/${userDataExportPath(userId)}`);
    if (email) url.searchParams.set('email', email);

    const res = await fetch(url, {
      headers: {
        [USER_DATA_EXPORT_TOKEN_HEADER[service]]: this.config.get<string>('internalServiceToken') ?? '',
        accept: 'application/json',
      },
      signal: AbortSignal.timeout(settings.sectionTimeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body: unknown = await res.json();
    assertSection(body);
    return body;
  }
}
