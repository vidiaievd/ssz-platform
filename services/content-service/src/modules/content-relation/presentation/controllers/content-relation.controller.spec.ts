jest.mock('../../../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));

import { ContentRelationController } from './content-relation.controller.js';

describe('ContentRelationController writes', () => {
  const make = () => {
    const execute = jest.fn().mockResolvedValue({ createdAt: new Date() });
    return {
      execute,
      controller: new ContentRelationController({ execute } as never, { execute } as never),
    };
  };
  const user = (isPlatformAdmin: boolean) => ({ userId: 'u-1', isPlatformAdmin }) as never;

  it('refuses anybody but a platform admin', async () => {
    const { controller, execute } = make();
    await expect(controller.createRelation({} as never, user(false))).rejects.toThrow(
      'INSUFFICIENT_PERMISSIONS',
    );
    await expect(controller.deleteRelation('edge', user(false))).rejects.toThrow(
      'INSUFFICIENT_PERMISSIONS',
    );
    expect(execute).not.toHaveBeenCalled();
  });

  it('lets a platform admin delete an edge', async () => {
    const { controller, execute } = make();
    await controller.deleteRelation('edge', user(true));
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
