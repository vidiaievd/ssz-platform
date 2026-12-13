jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));
// The mapper loads the generated Prisma client, which jest cannot import; no rows reach it here.
jest.mock('./mappers/container.mapper.js', () => ({ ContainerMapper: { toDomain: jest.fn() } }));
jest.mock('./mappers/enum-converters.js', () => ({
  domainContainerTypeToPrisma: jest.fn(),
  domainAccessTierToPrisma: jest.fn(),
}));

import { PrismaContainerCatalogReader } from './prisma-container-catalog.reader.js';
import type { ContainerCatalogCriteria } from '../../domain/repositories/container-catalog.reader.interface.js';

function makeReader() {
  const findMany = jest.fn().mockResolvedValue([]);
  const count = jest.fn().mockResolvedValue(0);
  const build = jest.fn().mockResolvedValue({ where: { deletedAt: null, AND: [] } });
  const reader = new PrismaContainerCatalogReader(
    { container: { findMany, count } } as never,
    { toPrismaOrderBy: () => [] } as never,
    { build } as never,
  );
  const where = () => (findMany.mock.calls[0][0] as { where: { AND: unknown[] } }).where;
  return { reader, build, where };
}

const criteria = (over: Partial<ContainerCatalogCriteria>): ContainerCatalogCriteria => ({
  userId: 'u-1',
  filters: {},
  includeHidden: false,
  sort: [],
  skip: 0,
  take: 10,
  ...over,
});

describe('PrismaContainerCatalogReader', () => {
  it('an anonymous visitor gets the public catalogue only (plan 91, 1.8-156)', async () => {
    const { reader, build, where } = makeReader();

    // includeHidden cannot open hidden courses to an anonymous caller.
    await reader.findPage(criteria({ userId: null, includeHidden: true }));

    expect(build.mock.calls[0][0].user).toBeNull();
    expect(where().AND).toContainEqual({
      visibility: 'PUBLIC',
      currentPublishedVersionId: { not: null },
      maintenanceStatus: { not: 'OBSOLETE' },
      archivedAt: null,
    });
  });

  it('a signed-in caller keeps their own obsolete and archived courses', async () => {
    const { reader, build, where } = makeReader();

    await reader.findPage(criteria({}));

    expect(build.mock.calls[0][0].user).toEqual({ userId: 'u-1' });
    expect(where().AND).toContainEqual({
      OR: [{ maintenanceStatus: { not: 'OBSOLETE' }, archivedAt: null }, { ownerUserId: 'u-1' }],
    });
  });
});
