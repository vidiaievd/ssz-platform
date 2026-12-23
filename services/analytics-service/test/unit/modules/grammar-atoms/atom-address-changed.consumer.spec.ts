import { jest } from '@jest/globals';
import type { ConsumeMessage } from 'amqplib';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { AtomAddressChangedConsumer } =
  await import('../../../../src/modules/grammar-atoms/atom-address-changed.consumer.js');

const TYPE = 'content.grammar_atom.address_changed';
const PAYLOAD = {
  from: '11111111-1111-4111-8111-111111111111',
  to: 'nb:passive.s-form',
  reason: 'linked',
  changedAt: '2026-12-22T10:00:00.000Z',
};

const msg = (content: unknown): ConsumeMessage =>
  ({
    content: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
    fields: { redelivered: true },
  }) as unknown as ConsumeMessage;

function setup(apply: () => Promise<unknown>) {
  const addresses = { apply: jest.fn(apply), aliasesOf: jest.fn() };
  const channel = { ack: jest.fn(), nack: jest.fn() };
  const consumer = new AtomAddressChangedConsumer(
    addresses as never,
    { get: () => undefined } as never,
  );
  return { addresses, channel, consumer };
}

describe('AtomAddressChangedConsumer (plan 101, step 14)', () => {
  it('applies the change under the event it came with', async () => {
    const { addresses, channel, consumer } = setup(async () => ({ evidence: 1, weakRules: 0 }));
    await consumer.handleMessage(channel, msg({ eventId: 'e1', payload: PAYLOAD }));

    expect(addresses.apply).toHaveBeenCalledWith(
      { eventId: 'e1', eventType: TYPE },
      { ...PAYLOAD, changedAt: new Date(PAYLOAD.changedAt) },
    );
    expect(channel.ack).toHaveBeenCalledTimes(1);
  });

  it('acks a repeat', async () => {
    const { channel, consumer } = setup(async () => null);
    await consumer.handleMessage(channel, msg({ eventId: 'e1', payload: PAYLOAD }));
    expect(channel.ack).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['not json', '{'],
    ['null', 'null'],
    ['no event id', { payload: PAYLOAD }],
    ['ids that do not fit the reason', { eventId: 'e1', payload: { ...PAYLOAD, to: null } }],
  ])('drops a malformed message: %s', async (_name, content) => {
    const { addresses, channel, consumer } = setup(async () => null);
    await consumer.handleMessage(channel, msg(content));
    expect(addresses.apply).not.toHaveBeenCalled();
    expect(channel.nack).toHaveBeenCalledWith(expect.anything(), false, false);
  });

  it('retries a failure however often it came: a lost change loses memory silently', async () => {
    const { channel, consumer } = setup(async () => {
      throw new Error('db down');
    });
    await consumer.handleMessage(channel, msg({ eventId: 'e1', payload: PAYLOAD }), 0);
    expect(channel.nack).toHaveBeenCalledWith(expect.anything(), false, true);
    expect(channel.ack).not.toHaveBeenCalled();
  });
});
