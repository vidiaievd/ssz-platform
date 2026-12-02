// The broker library pulls an ESM-only dependency jest's CommonJS run cannot load; nothing here connects.
jest.mock('amqp-connection-manager', () => ({ __esModule: true, default: { connect: jest.fn() } }));

import { ConflictException, GoneException, HttpException, NotFoundException } from '@nestjs/common';
import { Result } from '../../../shared/kernel/result.js';
import { DataExportWorker } from '../infrastructure/jobs/data-export.worker.js';
import { DataExportController } from './controllers/data-export.controller.js';
import { UserDeletedConsumer } from './events/user-deleted.consumer.js';

const user = { userId: 'user-1', roles: ['student'], isPlatformAdmin: false, adminLevel: null };
const ID = '33333333-3333-4333-8333-333333333333';

describe('DataExportController (plan 96, step 15)', () => {
  function make(command: unknown, query: unknown) {
    const commandBus = { execute: jest.fn().mockResolvedValue(command) };
    const queryBus = { execute: jest.fn().mockResolvedValue(query) };
    return { controller: new DataExportController(commandBus as never, queryBus as never), commandBus, queryBus };
  }

  it('answers the new request', async () => {
    const view = { id: ID, status: 'pending' };
    const { controller } = make(Result.ok(view), null);
    expect(await controller.request(user)).toBe(view);
  });

  it('turns the limit into 429 with the date', async () => {
    const { controller } = make(
      Result.fail({ code: 'EXPORT_RATE_LIMITED', nextAllowedAt: '2027-01-01T00:00:00.000Z' }),
      null,
    );
    const err = (await controller.request(user).catch((e: unknown) => e)) as HttpException;
    expect(err.getStatus()).toBe(429);
    expect(err.getResponse()).toMatchObject({ code: 'EXPORT_RATE_LIMITED', nextAllowedAt: '2027-01-01T00:00:00.000Z' });
  });

  it.each([
    ['NOT_FOUND', NotFoundException, 'EXPORT_NOT_FOUND'],
    ['NOT_READY', ConflictException, 'EXPORT_NOT_READY'],
    ['EXPIRED', GoneException, 'EXPORT_EXPIRED'],
    ['FILE_GONE', GoneException, 'FILE_GONE'],
  ] as const)('%s → %s', async (error, type, message) => {
    const { controller } = make(null, Result.fail(error));
    const err = await controller.file(user, ID, ID).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(type);
    expect((err as Error).message).toBe(message);
  });

  it('signs for the caller only', async () => {
    const { controller, queryBus } = make(null, Result.ok({ url: 'u', expiresAt: 'e' }));
    expect(await controller.download(user, ID)).toEqual({ url: 'u', expiresAt: 'e' });
    expect(queryBus.execute.mock.calls[0]![0]).toMatchObject({ userId: 'user-1', exportId: ID, assetId: null });
  });
});

describe('DataExportWorker', () => {
  const request = { id: 'exp-1' };

  function make() {
    const exports = { claimNext: jest.fn() };
    const collector = { collect: jest.fn().mockResolvedValue('ready') };
    const maintenance = { run: jest.fn().mockResolvedValue({ expired: 0, interrupted: 0, deleted: 0 }) };
    const reporter = { report: jest.fn().mockResolvedValue(true) };
    const worker = new DataExportWorker(
      exports as never,
      collector as never,
      maintenance as never,
      {} as never,
      reporter as never,
    );
    return { worker, exports, collector, maintenance, reporter };
  }

  it('reports the upkeep as data_export_cleanup — quiet when nothing changed (plan 96, step 17)', async () => {
    const m = make();
    await m.worker.upkeep();
    expect(m.reporter.report).toHaveBeenLastCalledWith(
      'data_export_cleanup',
      expect.objectContaining({ quiet: true, summary: { expired: 0, interrupted: 0, deleted: 0 } }),
    );

    m.maintenance.run.mockResolvedValueOnce({ expired: 1, interrupted: 0, deleted: 2 });
    await m.worker.upkeep();
    expect(m.reporter.report).toHaveBeenLastCalledWith('data_export_cleanup', expect.objectContaining({ quiet: false }));

    m.maintenance.run.mockRejectedValueOnce(new Error('db down'));
    await m.worker.upkeep();
    expect(m.reporter.report).toHaveBeenLastCalledWith(
      'data_export_cleanup',
      expect.objectContaining({ outcome: 'failed', error: 'db down', quiet: false }),
    );
  });

  it('drains the waiting requests one by one', async () => {
    const m = make();
    m.exports.claimNext.mockResolvedValueOnce(request).mockResolvedValueOnce({ id: 'exp-2' }).mockResolvedValue(null);

    expect(await m.worker.tick()).toBe(2);
    expect(m.collector.collect.mock.calls.map(([r]) => r.id)).toEqual(['exp-1', 'exp-2']);
  });

  it('a collector crash does not stop the next request', async () => {
    const m = make();
    m.exports.claimNext.mockResolvedValueOnce(request).mockResolvedValueOnce({ id: 'exp-2' }).mockResolvedValue(null);
    m.collector.collect.mockRejectedValueOnce(new Error('bug'));

    expect(await m.worker.tick()).toBe(2);
  });

  it('a tick while the previous one runs does nothing', async () => {
    const m = make();
    let release!: () => void;
    m.exports.claimNext.mockReturnValueOnce(new Promise((r) => (release = () => r(null))));

    const first = m.worker.tick();
    expect(await m.worker.tick()).toBe(0);
    release();
    await first;
    expect(m.exports.claimNext).toHaveBeenCalledTimes(1);
  });
});

describe('UserDeletedConsumer', () => {
  const msg = (body: unknown, redelivered = false) =>
    ({ content: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)), fields: { redelivered } }) as never;

  function make(execute = jest.fn().mockResolvedValue(1)) {
    const channel = { ack: jest.fn(), nack: jest.fn() };
    const consumer = new UserDeletedConsumer({} as never, { execute } as never);
    return { consumer, channel, execute };
  }

  it("erases the user's requests and acks", async () => {
    const m = make();
    await m.consumer.handle(m.channel, msg({ eventId: 'e', payload: { userId: 'user-1', email: 'x@y' } }));
    expect(m.execute.mock.calls[0]![0]).toMatchObject({ userId: 'user-1' });
    expect(m.channel.ack).toHaveBeenCalled();
  });

  it.each([['not JSON', '{'], ['no user', { payload: {} }]])('drops %s', async (_label, body) => {
    const m = make();
    await m.consumer.handle(m.channel, msg(body));
    expect(m.channel.nack).toHaveBeenCalledWith(expect.anything(), false, false);
    expect(m.execute).not.toHaveBeenCalled();
  });

  it('requeues a failure once', async () => {
    const m = make(jest.fn().mockRejectedValue(new Error('db')));
    await m.consumer.handle(m.channel, msg({ payload: { userId: 'u' } }));
    expect(m.channel.nack).toHaveBeenLastCalledWith(expect.anything(), false, true);
    await m.consumer.handle(m.channel, msg({ payload: { userId: 'u' } }, true));
    expect(m.channel.nack).toHaveBeenLastCalledWith(expect.anything(), false, false);
  });
});
