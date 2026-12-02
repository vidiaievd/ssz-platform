import { NotFoundException } from '@nestjs/common';
import { USER_DATA_SERVICES } from '@ssz/contracts';
import { GetErasureHandler, ListErasuresHandler } from './application/queries/erasure-queries.handler.js';
import { toErasureDetail, toErasureListItem } from './application/queries/erasure.view.js';
import { GetErasureQuery, ListErasuresQuery } from './application/queries/list-erasures.query.js';
import type { UserErasure } from './domain/erasure.js';
import { AdminErasuresController } from './presentation/controllers/admin-erasures.controller.js';

const NOW = new Date('2026-12-03T12:00:00Z');
const report = (service: string) => ({
  service: service as never,
  outcome: 'erased' as const,
  counts: { rows: 1 },
  erasedAt: new Date('2026-12-02T10:00:00Z'),
  receivedAt: new Date('2026-12-02T10:00:01Z'),
});

const erasure: UserErasure = {
  userId: 'u1',
  openedAt: new Date('2026-12-02T10:00:00Z'),
  deletedAt: new Date('2026-12-02T09:59:59Z'),
  completedAt: null,
  reports: USER_DATA_SERVICES.filter((s) => s !== 'media').map(report),
};

describe('erasure ledger — admin reads (plan 96, step 17)', () => {
  it('a row says who is missing and is overdue past the threshold', () => {
    expect(toErasureListItem(erasure, NOW, 24)).toMatchObject({
      status: 'overdue',
      reported: 11,
      expected: 12,
      missing: ['media'],
    });
    expect(toErasureListItem(erasure, NOW, 48).status).toBe('pending');
  });

  it('the detail lists every service in the contract order, the silent one unreported', () => {
    const detail = toErasureDetail(erasure, NOW, 24);
    expect(detail.services.map((s) => s.service)).toEqual([...USER_DATA_SERVICES]);
    expect(detail.services.find((s) => s.service === 'media')).toEqual({
      service: 'media',
      reported: false,
      outcome: null,
      counts: {},
      erasedAt: null,
      receivedAt: null,
    });
    expect(detail.services.find((s) => s.service === 'auth')).toMatchObject({ reported: true, outcome: 'erased' });
  });

  it('the list passes the threshold as a date and pages through the store', async () => {
    const repo = { list: jest.fn().mockResolvedValue({ items: [erasure], total: 1 }) };
    const config = { get: () => ({ overdueHours: 24 }) };
    const page = await new ListErasuresHandler(repo as never, config as never).execute(new ListErasuresQuery('overdue', 2, 10));
    const [status, overdueBefore, p, limit] = repo.list.mock.calls[0];
    expect([status, p, limit]).toEqual(['overdue', 2, 10]);
    expect(Date.now() - (overdueBefore as Date).getTime()).toBeGreaterThanOrEqual(24 * 3_600_000 - 1000);
    expect(page).toMatchObject({ total: 1, page: 2, limit: 10, overdueHours: 24 });
  });

  it('an unknown user is 404', async () => {
    const repo = { find: jest.fn().mockResolvedValue(null) };
    const handler = new GetErasureHandler(repo as never, { get: () => undefined } as never);
    expect(await handler.execute(new GetErasureQuery('u2'))).toBeNull();
    const controller = new AdminErasuresController({ execute: (q: unknown) => handler.execute(q as never) } as never);
    await expect(controller.get('u2')).rejects.toBeInstanceOf(NotFoundException);
  });
});
