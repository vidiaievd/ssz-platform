import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type {
  CatalogLanguage,
  ICatalogLanguagesReader,
} from '../../application/ports/catalog-languages.reader.js';

/**
 * A course counts when anybody may find and enrol in it: `public`, a published version, not
 * deleted or archived, not `obsolete` (plan 90 Q5 — it leaves the catalogue). Modules and
 * collections are not courses a learner starts with.
 */
@Injectable()
export class CatalogLanguagesPrismaReader implements ICatalogLanguagesReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(): Promise<CatalogLanguage[]> {
    const rows = await this.prisma.container.groupBy({
      by: ['targetLanguage'],
      where: {
        containerType: 'COURSE',
        visibility: 'PUBLIC',
        currentPublishedVersionId: { not: null },
        deletedAt: null,
        archivedAt: null,
        maintenanceStatus: { not: 'OBSOLETE' },
      },
      _count: { _all: true },
    });
    return rows
      .map((r) => ({ code: r.targetLanguage, courses: r._count._all }))
      .sort((a, b) => b.courses - a.courses || a.code.localeCompare(b.code));
  }
}
