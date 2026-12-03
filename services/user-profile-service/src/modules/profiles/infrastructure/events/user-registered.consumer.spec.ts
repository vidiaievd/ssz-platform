jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import type { ConsumeMessage } from 'amqplib';
import { CreateProfileCommand } from '../../application/commands/create-profile/create-profile.command.js';
import { UserRegisteredConsumer, profileLocaleFromEvent } from './user-registered.consumer.js';

function msg(body: unknown): ConsumeMessage {
  return {
    content: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)),
    fields: { routingKey: 'auth.user.registered', redelivered: false },
  } as unknown as ConsumeMessage;
}

function setup(opts: { processed?: boolean; fail?: boolean } = {}) {
  const commandBus = {
    execute: jest.fn((_command: unknown) => (opts.fail ? Promise.reject(new Error('db down')) : Promise.resolve('p-1'))),
  };
  const prisma = { userEmailIndex: { upsert: jest.fn().mockResolvedValue({}) } };
  const processed = {
    isProcessed: jest.fn().mockResolvedValue(opts.processed ?? false),
    markProcessed: jest.fn().mockResolvedValue(undefined),
  };
  const channel = { ack: jest.fn(), nack: jest.fn() };
  const consumer = new UserRegisteredConsumer(commandBus as any, prisma as any, processed as any, 'amqp://x');
  return { consumer, channel, commandBus, prisma, processed };
}

const event = (payload: Record<string, unknown>) => ({
  eventId: 'e-1',
  eventType: 'auth.user.registered',
  payload: { userId: 'u-1', email: 'anna@example.com', roles: ['student'], ...payload },
});

describe('profileLocaleFromEvent', () => {
  it.each([
    ['uk', 'uk'],
    ['ru', 'ru'],
    ['nb', 'nb'],
    ['en', 'en'],
    [' RU ', 'ru'],
    ['de', undefined],
    ['nb-NO', undefined],
    ['', undefined],
    [null, undefined],
    [undefined, undefined],
  ])('%p → %p', (raw, expected) => {
    expect(profileLocaleFromEvent(raw as string | null | undefined)).toBe(expected);
  });
});

describe('UserRegisteredConsumer', () => {
  it('creates the profile in the language chosen at registration (plan 97, step 6)', async () => {
    const { consumer, channel, commandBus, processed } = setup();
    await consumer.handle(channel, msg(event({ locale: 'ru' })));

    const command = commandBus.execute.mock.calls[0][0] as CreateProfileCommand;
    expect(command).toBeInstanceOf(CreateProfileCommand);
    expect(command.userId).toBe('u-1');
    expect(command.displayName).toBe('anna');
    expect(command.uiLocale).toBe('ru');
    expect(processed.markProcessed).toHaveBeenCalledWith('e-1', 'auth.user.registered');
    expect(channel.ack).toHaveBeenCalled();
  });

  it('leaves the default to the profile when the event has no locale (before plan 97)', async () => {
    const { consumer, channel, commandBus } = setup();
    await consumer.handle(channel, msg(event({})));
    expect((commandBus.execute.mock.calls[0][0] as CreateProfileCommand).uiLocale).toBeUndefined();
    expect(channel.ack).toHaveBeenCalled();
  });

  it('keeps the e-mail index with the whole role set', async () => {
    const { consumer, channel, prisma } = setup();
    await consumer.handle(channel, msg(event({ roles: ['student', 'tutor'] })));
    expect(prisma.userEmailIndex.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: { userId: 'u-1', email: 'anna@example.com', roles: ['student', 'tutor'] } }),
    );
  });

  it('acks a duplicate without creating anything', async () => {
    const { consumer, channel, commandBus } = setup({ processed: true });
    await consumer.handle(channel, msg(event({ locale: 'uk' })));
    expect(commandBus.execute).not.toHaveBeenCalled();
    expect(channel.ack).toHaveBeenCalled();
  });

  it('nacks a broken message and a failed write without requeue', async () => {
    const broken = setup();
    await broken.consumer.handle(broken.channel, msg('{not json'));
    expect(broken.channel.nack).toHaveBeenCalledWith(expect.anything(), false, false);

    const failed = setup({ fail: true });
    await failed.consumer.handle(failed.channel, msg(event({ locale: 'nb' })));
    expect(failed.channel.nack).toHaveBeenCalledWith(expect.anything(), false, false);
    expect(failed.processed.markProcessed).not.toHaveBeenCalled();
  });
});
