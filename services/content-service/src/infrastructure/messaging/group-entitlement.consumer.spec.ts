jest.mock('../database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { GroupEntitlementConsumer } from './group-entitlement.consumer.js';

/** Plan 91, 1.8-195: an announced removal ends the group grant, whichever group wrote it. */
describe('GroupEntitlementConsumer — a removal', () => {
  const run = async (grant: { id: string } | null) => {
    const contentEntitlement = {
      findFirst: jest.fn().mockResolvedValue(grant),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const consumer = new GroupEntitlementConsumer({} as never, { contentEntitlement } as never, {} as never);
    await (consumer as any).applyEvent('school.group.material.removed', {
      userId: 'u-1',
      courseId: 'c-1',
      groupId: 'g-later',
    });
    return contentEntitlement;
  };

  it('revokes the learner’s group grant for the course', async () => {
    const entitlements = await run({ id: 'e-1' });

    expect(entitlements.findFirst).toHaveBeenCalledWith({
      where: { userId: 'u-1', containerId: 'c-1', revokedAt: null, sourceReference: { startsWith: 'group:' } },
    });
    expect(entitlements.update).toHaveBeenCalledWith({
      where: { id: 'e-1' },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('does nothing when no group granted it', async () => {
    expect((await run(null)).update).not.toHaveBeenCalled();
  });
});
