import { jest } from '@jest/globals';

jest.unstable_mockModule('../../../../src/infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { AtomsFlaggedConsumer } =
  await import('../../../../src/modules/weak-rules/consumers/atoms-flagged.consumer.js');

const OLD = '11111111-1111-4111-8111-111111111111';
const KEY = 'nb:passive.s-form';

describe('AtomsFlaggedConsumer — an atom that changed address (plan 101, step 16)', () => {
  it('writes one row under the key for both ids, a target if either was', async () => {
    const written: unknown[][] = [];
    const tx = {
      processedEvent: { createMany: async () => ({ count: 1 }) },
      $executeRaw: async (_sql: TemplateStringsArray, ...values: unknown[]) => written.push(values),
    };
    const consumer = new (AtomsFlaggedConsumer as any)(
      { get: () => undefined },
      { $transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) },
      { aliasesOf: async () => new Map([[OLD, KEY]]) },
    );
    const channel = { ack: jest.fn(), nack: jest.fn() };
    const flag = (atomId: string, inExerciseTargets: boolean) => ({
      atomType: 'grammar_rule_atom',
      atomId,
      inExerciseTargets,
    });

    await consumer.handleMessage(channel, {
      fields: {},
      content: Buffer.from(
        JSON.stringify({
          eventId: 'e1',
          eventType: 'exercise.feedback.atoms_flagged',
          payload: {
            userId: 'u1',
            exerciseId: 'ex1',
            source: 'ai_review',
            occurredAt: '2026-12-22T10:00:00.000Z',
            atoms: [flag(KEY, false), flag(OLD, true)],
          },
        }),
      ),
    });

    expect(written).toHaveLength(1);
    expect(written[0]).toContain(KEY);
    expect(written[0]).not.toContain(OLD);
    expect(written[0]).toContain(true);
    expect(channel.ack).toHaveBeenCalledTimes(1);
  });
});
