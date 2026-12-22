import { jest } from '@jest/globals';
import { settleMessage as settle } from '@ssz/contracts';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { ArchiveAllConsumer, archivedPayload } = await import('../../../../src/modules/event-archive/consumers/archive-all.consumer.js');

// Plan 91, 1.8-118: a repeat event went round the queue, and a nack on a closed channel took the service down.

type Handler = (channel: unknown, exchange: string, msg: unknown) => Promise<void>;

function message(body: object, redelivered = false) {
  return { content: Buffer.from(JSON.stringify(body)), fields: { routingKey: 'ops.job.reported', redelivered } };
}

function consumer(createMany: jest.Mock) {
  const c = new ArchiveAllConsumer({ get: () => undefined } as never, { eventArchive: { createMany } } as never);
  return (c as unknown as { handleMessage: Handler }).handleMessage.bind(c);
}

const event = { eventId: 'ab3a87a5-0dfe-4068-8a1d-856a3f0b230a', eventType: 'ops.job.reported', source: 'media', payload: {} };

describe('ArchiveAllConsumer', () => {
  it('archives by one INSERT that skips a repeated eventId, then acks', async () => {
    const createMany = jest.fn(async () => ({ count: 0 }));
    const channel = { ack: jest.fn(), nack: jest.fn() };
    await consumer(createMany)(channel, 'operations.events', message(event));
    expect(createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true, data: [expect.objectContaining({ eventId: event.eventId })] }),
    );
    expect(channel.ack).toHaveBeenCalledTimes(1);
    expect(channel.nack).not.toHaveBeenCalled();
  });

  it('survives a channel closed under it instead of throwing out of the consume callback', async () => {
    const closed = () => {
      throw new Error('Channel closed');
    };
    const channel = { ack: jest.fn(closed), nack: jest.fn(closed) };
    await expect(consumer(jest.fn(async () => ({ count: 1 })))(channel, 'operations.events', message(event))).resolves.toBeUndefined();
    await expect(
      consumer(
        jest.fn(async () => {
          throw new Error('db down');
        }),
      )(channel, 'operations.events', message(event)),
    ).resolves.toBeUndefined();
  });
});

// Plan 91, 1.8-189: the archive goes into every backup, so what lets its holder act as someone stays out.
describe('archivedPayload', () => {
  it.each([
    ['auth.password_reset_requested', { userId: 'u', resetUrl: 'x' }, { userId: 'u' }],
    ['auth.email_verification_requested', { userId: 'u', code: '123456', verificationUrl: 'x' }, { userId: 'u' }],
    ['school.invitation.sent', { invitationId: 'i', invitationUrl: 'x', invitationToken: 't' }, { invitationId: 'i' }],
    ['tutoring.invitation.sent', { invitationId: 'i', invitationUrl: 'x', invitationToken: 't' }, { invitationId: 'i' }],
    ['auth.user.deleted', { userId: 'u', email: 'a@b.c' }, { userId: 'u' }],
  ])('%s keeps no secret', (routingKey, published, archived) => {
    expect(archivedPayload(routingKey, published)).toEqual(archived);
  });

  it('leaves other events, their `code` included, and the message itself alone', () => {
    const published = { code: 'tutor_pro', email: 'a@b.c' };
    expect(archivedPayload('subscription.plan.changed', published)).toEqual(published);
    const reset = { resetUrl: 'x' };
    archivedPayload('auth.password_reset_requested', reset);
    expect(reset).toEqual({ resetUrl: 'x' });
    expect(archivedPayload('any.event', null)).toEqual({});
  });
});

// The shared helper every consumer settles with (`@ssz/contracts`, step 11 of the fix pass).
describe('settleMessage', () => {
  const msg = message(event) as never;
  it('requeues, drops or acks as asked', () => {
    const channel = { ack: jest.fn(), nack: jest.fn() };
    const logger = { warn: jest.fn() };
    settle(channel as never, msg, 'requeue', logger);
    settle(channel as never, msg, 'drop', logger);
    settle(channel as never, msg, 'ack', logger);
    expect(channel.nack.mock.calls).toEqual([
      [msg, false, true],
      [msg, false, false],
    ]);
    expect(channel.ack).toHaveBeenCalledWith(msg);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('logs instead of throwing when the channel is gone', () => {
    const channel = {
      ack: jest.fn(() => {
        throw new Error('Channel closed');
      }),
      nack: jest.fn(),
    };
    const logger = { warn: jest.fn() };
    expect(() => settle(channel as never, msg, 'ack', logger)).not.toThrow();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Channel closed'));
  });
});
