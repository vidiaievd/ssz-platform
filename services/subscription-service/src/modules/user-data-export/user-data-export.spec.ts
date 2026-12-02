jest.mock('../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { ExportUserDataHandler } from './application/queries/export-user-data.handler.js';
import { ExportUserDataQuery } from './application/queries/export-user-data.query.js';
import { UserDataExportPrismaReader } from './infrastructure/persistence/user-data-export.prisma.reader.js';

// Plan 96, step 14.

const at = new Date('2026-11-01T10:00:00Z');
const later = new Date('2026-12-01T10:00:00Z');

function setup(account: unknown) {
  const prisma = { billingAccount: { findUnique: jest.fn().mockResolvedValue(account) } };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

// A Prisma Decimal for what the reader calls on it.
const decimal = (value: string) => ({ toFixed: () => value });

describe('UserDataExportPrismaReader', () => {
  it("reads the user's own payer account only", async () => {
    const { prisma, reader } = setup(null);

    expect(await reader.read('u1')).toEqual({
      sections: { account: [], subscriptions: [], grants: [] },
      assets: [],
    });
    expect(prisma.billingAccount.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { type_externalId: { type: 'user', externalId: 'u1' } } }),
    );
  });

  it('gives the plan history and the grants without the administrators who made them', async () => {
    const { reader } = setup({
      id: 'acc-1',
      type: 'user',
      externalId: 'u1',
      revision: 4,
      createdAt: at,
      subscriptions: [
        {
          id: 's1',
          planId: 'p1',
          plan: { code: 'free_individual', name: 'Free' },
          planVersion: 2,
          status: 'canceled',
          periodStart: at,
          periodEnd: null,
          createdBy: 'system',
          createdAt: at,
          endedAt: later,
          endedBy: 'admin-1',
        },
      ],
      grants: [
        {
          id: 'g1',
          featureKey: 'ai.practice',
          enabled: true,
          monthlyCredits: decimal('100.000000'),
          limits: {},
          startsAt: at,
          endsAt: later,
          reason: 'pilot',
          createdBy: 'admin-2',
          createdAt: at,
          revokedAt: null,
          revokedBy: null,
        },
      ],
    });

    const { sections } = await reader.read('u1');

    expect(sections).toEqual({
      account: [{ createdAt: at }],
      subscriptions: [
        {
          planCode: 'free_individual',
          planName: 'Free',
          planVersion: 2,
          status: 'canceled',
          periodStart: at,
          periodEnd: null,
          createdAt: at,
          endedAt: later,
        },
      ],
      grants: [
        {
          featureKey: 'ai.practice',
          enabled: true,
          monthlyCredits: '100.000000',
          limits: {},
          startsAt: at,
          endsAt: later,
          reason: 'pilot',
          createdAt: at,
          revokedAt: null,
        },
      ],
    });
    expect(JSON.stringify(sections)).not.toMatch(/admin-1|admin-2|acc-1/);
  });
});

describe('ExportUserDataHandler', () => {
  it("wraps the reader's rows into subscription's section", async () => {
    const reader = { read: jest.fn().mockResolvedValue({ sections: { grants: [] }, assets: [] }) };

    const section = await new ExportUserDataHandler(reader).execute(new ExportUserDataQuery('u1'));

    expect(reader.read).toHaveBeenCalledWith('u1');
    expect(section).toMatchObject({
      service: 'subscription',
      formatVersion: 1,
      userId: 'u1',
      sections: { grants: [] },
      assets: [],
    });
  });
});
