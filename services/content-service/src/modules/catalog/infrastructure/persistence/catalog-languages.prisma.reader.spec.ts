jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({ PrismaService: class {} }));

import { CatalogLanguagesPrismaReader } from './catalog-languages.prisma.reader.js';

describe('CatalogLanguagesPrismaReader', () => {
  it('counts live public published courses per language, most courses first', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      { targetLanguage: 'en', _count: { _all: 1 } },
      { targetLanguage: 'nb', _count: { _all: 4 } },
      { targetLanguage: 'de', _count: { _all: 1 } },
    ]);
    const reader = new CatalogLanguagesPrismaReader({ container: { groupBy } } as never);

    await expect(reader.read()).resolves.toEqual([
      { code: 'nb', courses: 4 },
      { code: 'de', courses: 1 },
      { code: 'en', courses: 1 },
    ]);
    expect(groupBy.mock.calls[0][0].where).toEqual({
      containerType: 'COURSE',
      visibility: 'PUBLIC',
      currentPublishedVersionId: { not: null },
      deletedAt: null,
      archivedAt: null,
      maintenanceStatus: { not: 'OBSOLETE' },
    });
  });
});
