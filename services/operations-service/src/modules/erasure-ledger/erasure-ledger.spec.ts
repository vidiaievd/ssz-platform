// The broker library pulls an ESM-only dependency jest's CommonJS run cannot load; nothing here connects.
jest.mock('amqp-connection-manager', () => ({ __esModule: true, default: { connect: jest.fn() } }));

import { USER_DATA_SERVICES } from '@ssz/contracts';
import { RecordErasureReportHandler } from './application/commands/record-erasure-report.handler.js';
import { RecordErasureReportCommand } from './application/commands/record-erasure-report.command.js';
import { erasureStatus, missingServices, parseErasureReport } from './domain/erasure.js';
import { deletedAtOf, ErasureUserDeletedConsumer } from './presentation/events/erasure-user-deleted.consumer.js';
import { serviceOfExchange, UserErasedConsumer } from './presentation/events/user-erased.consumer.js';

const NOW = new Date('2026-12-03T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

describe('erasure ledger — domain (plan 96, step 16)', () => {
  it('is complete once completedAt is set, whatever the age', () => {
    expect(erasureStatus({ openedAt: hoursAgo(100), deletedAt: null, completedAt: hoursAgo(1) }, NOW, 24)).toBe(
      'complete',
    );
  });

  it('turns overdue past the threshold, counted from the deletion when known', () => {
    expect(erasureStatus({ openedAt: hoursAgo(2), deletedAt: hoursAgo(25), completedAt: null }, NOW, 24)).toBe(
      'overdue',
    );
    expect(erasureStatus({ openedAt: hoursAgo(25), deletedAt: hoursAgo(2), completedAt: null }, NOW, 24)).toBe(
      'pending',
    );
    expect(erasureStatus({ openedAt: hoursAgo(25), deletedAt: null, completedAt: null }, NOW, 24)).toBe('overdue');
  });

  it('lists the silent services in the contract order', () => {
    expect(missingServices(USER_DATA_SERVICES.filter((s) => s !== 'media' && s !== 'auth'))).toEqual([
      'auth',
      'media',
    ]);
    expect(missingServices(USER_DATA_SERVICES)).toEqual([]);
  });

  const report = {
    service: 'learning',
    userId: 'u1',
    erasedAt: '2026-12-03T11:00:00.000Z',
    outcome: 'erased',
    counts: { enrollments: 2, bogus: 'x', negative: -1 },
  };

  it('takes a report of the exchange service and keeps only numeric counts', () => {
    expect(parseErasureReport('learning', report)).toEqual({
      userId: 'u1',
      report: {
        service: 'learning',
        outcome: 'erased',
        counts: { enrollments: 2 },
        erasedAt: new Date('2026-12-03T11:00:00.000Z'),
      },
    });
  });

  it('refuses a report naming another service, or without user, outcome or date', () => {
    expect(parseErasureReport('media', report)).toBeNull();
    expect(parseErasureReport('learning', { ...report, userId: '' })).toBeNull();
    expect(parseErasureReport('learning', { ...report, outcome: 'done' })).toBeNull();
    expect(parseErasureReport('learning', { ...report, erasedAt: 'yesterday' })).toBeNull();
    expect(parseErasureReport('learning', null)).toBeNull();
  });
});

describe('RecordErasureReportHandler', () => {
  it('stores a valid report and refuses a malformed one without touching the store', async () => {
    const repo = { open: jest.fn(), recordReport: jest.fn().mockResolvedValue({ outcome: 'recorded', completed: true }) };
    const handler = new RecordErasureReportHandler(repo as never);
    const payload = { service: 'ai', userId: 'u1', erasedAt: NOW.toISOString(), outcome: 'nothing_to_erase', counts: {} };

    expect(await handler.execute(new RecordErasureReportCommand('e1', 'ai', payload))).toBe('recorded');
    expect(repo.recordReport).toHaveBeenCalledWith(
      'e1',
      'u1',
      { service: 'ai', outcome: 'nothing_to_erase', counts: {}, erasedAt: NOW },
      expect.any(Date),
    );

    expect(await handler.execute(new RecordErasureReportCommand('e2', 'media', payload))).toBe('malformed');
    expect(repo.recordReport).toHaveBeenCalledTimes(1);
  });
});

function message(body: unknown, exchange = 'auth.events', redelivered = false) {
  return {
    content: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)),
    fields: { exchange, redelivered },
  } as never;
}

describe('ErasureUserDeletedConsumer', () => {
  it('dates the row by the envelope (auth names it occurredAt) or now', () => {
    expect(deletedAtOf({ occurredAt: '2026-12-01T00:00:00Z' }, NOW)).toEqual(new Date('2026-12-01T00:00:00Z'));
    expect(deletedAtOf({ timestamp: '2026-12-02T00:00:00Z' }, NOW)).toEqual(new Date('2026-12-02T00:00:00Z'));
    expect(deletedAtOf({ occurredAt: 'nope' }, NOW)).toBe(NOW);
  });

  it('opens the row and acks; drops a message without a user', async () => {
    const execute = jest.fn().mockResolvedValue(undefined);
    const consumer = new ErasureUserDeletedConsumer({} as never, { execute } as never);
    const channel = { ack: jest.fn(), nack: jest.fn() };

    await consumer.handle(channel, message({ eventId: 'e', occurredAt: '2026-12-01T00:00:00Z', payload: { userId: 'u1' } }));
    expect(execute.mock.calls[0][0]).toMatchObject({ userId: 'u1', deletedAt: new Date('2026-12-01T00:00:00Z') });
    expect(channel.ack).toHaveBeenCalledTimes(1);

    await consumer.handle(channel, message({ eventId: 'e', payload: {} }));
    expect(channel.nack).toHaveBeenLastCalledWith(expect.anything(), false, false);
  });
});

describe('UserErasedConsumer', () => {
  it('knows a service only by its own exchange', () => {
    expect(serviceOfExchange('profile.events')).toBe('user-profile');
    expect(serviceOfExchange('exercise-engine.events')).toBe('exercise-engine');
    expect(serviceOfExchange('operations.events')).toBeNull();
    expect(serviceOfExchange('nope')).toBeNull();
  });

  function make(result: unknown) {
    const execute = jest.fn().mockImplementation(async () => {
      if (result instanceof Error) throw result;
      return result;
    });
    return { consumer: new UserErasedConsumer({} as never, { execute } as never), execute };
  }

  it('records a report under the exchange service and acks a repeat too', async () => {
    const { consumer, execute } = make('repeated');
    const channel = { ack: jest.fn(), nack: jest.fn() };
    await consumer.handle(channel, message({ eventId: 'e1', payload: { userId: 'u1' } }, 'media.events'));
    expect(execute.mock.calls[0][0]).toMatchObject({ eventId: 'e1', fromService: 'media', payload: { userId: 'u1' } });
    expect(channel.ack).toHaveBeenCalledTimes(1);
  });

  it('drops a report from an unknown exchange, without an id, or malformed', async () => {
    const channel = { ack: jest.fn(), nack: jest.fn() };
    const { consumer, execute } = make('malformed');
    await consumer.handle(channel, message({ eventId: 'e1', payload: {} }, 'operations.events'));
    await consumer.handle(channel, message({ payload: {} }, 'media.events'));
    await consumer.handle(channel, message('{', 'media.events'));
    expect(execute).not.toHaveBeenCalled();
    await consumer.handle(channel, message({ eventId: 'e1', payload: {} }, 'media.events'));
    expect(channel.nack).toHaveBeenCalledTimes(4);
    for (const call of channel.nack.mock.calls) expect(call[2]).toBe(false);
    expect(channel.ack).not.toHaveBeenCalled();
  });

  it('requeues a store failure once', async () => {
    const { consumer } = make(new Error('db down'));
    const channel = { ack: jest.fn(), nack: jest.fn() };
    await consumer.handle(channel, message({ eventId: 'e1', payload: {} }, 'ai.events'));
    await consumer.handle(channel, message({ eventId: 'e1', payload: {} }, 'ai.events', true));
    expect(channel.nack.mock.calls.map((c) => c[2])).toEqual([true, false]);
  });
});
