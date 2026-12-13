jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({ PrismaService: class {} }));
// The package exports only an ESM entry, which this CommonJS jest cannot resolve.
jest.mock(
  '@ssz/contracts',
  () => ({
    settleMessage: (ch: { ack(m: unknown): void; nack(m: unknown, a?: boolean, r?: boolean): void }, m: unknown, how: string) =>
      how === 'ack' ? ch.ack(m) : ch.nack(m, false, how === 'requeue'),
    ...jest.requireActual('../../../../../../../packages/contracts/src/events/operations/index.ts'),
    EXCHANGES: { SCHEDULING: 'scheduling.events' },
    SCHEDULING_EVENT_TYPES: { ALERT_RAISED: 'scheduling.alert.raised' },
  }),
  { virtual: true },
);

import { AlertEscalationService } from './alert-escalation.service.js';

const NOW = new Date('2026-12-03T12:00:00Z');

function make(over: { stale?: unknown[]; requests?: unknown[]; publishFails?: boolean } = {}) {
  const prisma = {
    alert: {
      findMany: jest.fn(({ where }: { where: { kind: string } }) =>
        Promise.resolve(where.kind === 'overload' ? (over.stale ?? []) : []),
      ),
      update: jest.fn().mockResolvedValue(undefined),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'al-new', schoolId: 's1', kind: 'uncovered' }),
    },
    substituteRequest: { findMany: jest.fn().mockResolvedValue(over.requests ?? []) },
  };
  const publisher = {
    publish: jest.fn(() => (over.publishFails ? Promise.reject(new Error('outbox down')) : Promise.resolve())),
  };
  const reporter = { report: jest.fn().mockResolvedValue(true) };
  return { service: new AlertEscalationService(prisma as never, publisher as never, reporter), prisma, publisher, reporter };
}

const stale = { id: 'al-1', schoolId: 's1', kind: 'overload', entityType: null, entityId: null, occurredAt: new Date('2026-12-01T00:00:00Z') };

describe('AlertEscalationService (plan 96, step 17)', () => {
  it('escalates a stale alert once and marks it', async () => {
    const { service, prisma, publisher } = make({ stale: [stale] });
    expect(await service.escalateStale('overload', NOW)).toEqual({ escalated: 1, failed: 0 });
    expect(prisma.alert.findMany.mock.calls[0][0].where).toMatchObject({ escalatedAt: null, status: 'raised' });
    expect(publisher.publish).toHaveBeenCalledTimes(1);
    expect(prisma.alert.update).toHaveBeenCalledWith({ where: { id: 'al-1' }, data: { escalatedAt: NOW } });
  });

  it('a failed publish leaves the alert unmarked for the next pass', async () => {
    const { service, prisma } = make({ stale: [stale], publishFails: true });
    expect(await service.escalateStale('overload', NOW)).toEqual({ escalated: 0, failed: 1 });
    expect(prisma.alert.update).not.toHaveBeenCalled();
  });

  it('reports one pass; quiet when nothing happened, failed when something did not go', async () => {
    const quiet = make();
    await quiet.service.run();
    expect(quiet.reporter.report).toHaveBeenCalledWith(
      'alert_escalation',
      expect.objectContaining({ quiet: true, outcome: 'ok', summary: { escalated: 0, uncoveredRaised: 0, failed: 0 } }),
    );

    const failing = make({ stale: [stale], publishFails: true });
    await failing.service.run();
    expect(failing.reporter.report).toHaveBeenCalledWith(
      'alert_escalation',
      expect.objectContaining({ outcome: 'failed', quiet: false }),
    );
  });

  it('a crashed pass is reported as failed', async () => {
    const { service, prisma, reporter } = make();
    prisma.alert.findMany.mockRejectedValueOnce(new Error('db down'));
    expect(await service.run()).toBeNull();
    expect(reporter.report).toHaveBeenCalledWith('alert_escalation', expect.objectContaining({ error: 'db down' }));
  });
});
