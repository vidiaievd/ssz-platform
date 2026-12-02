import { BadRequestException } from '@nestjs/common';
import { AdminLevel } from '@ssz/contracts';
import { toAdminActionPerformedEvent } from '../../../infrastructure/audit/admin-action.event.js';
import { AdminDataExportsController } from '../presentation/controllers/admin-data-exports.controller.js';
import { RequestSupportExportCommand } from './commands/request-support-export.command.js';
import { RequestSupportExportHandler } from './commands/request-support-export.handler.js';
import { ListUserExportsHandler } from './queries/list-user-exports.handler.js';
import { ListUserExportsQuery } from './queries/list-user-exports.query.js';

const ROW = {
  id: 'exp-9',
  userId: 'u1',
  status: 'pending',
  trigger: 'admin',
  requestedAt: new Date('2026-12-03T12:00:00Z'),
  startedAt: null,
  finishedAt: null,
  expiresAt: null,
  archiveAssetId: 'asset-secret',
  sizeBytes: null,
  fileAssetIds: [],
  failure: null,
};

describe('support export (plan 96, step 17)', () => {
  it('opens an admin request with its trail entry, the export id in `after`', async () => {
    let entry: unknown;
    const repo = {
      requestBySupport: jest.fn(async (_userId: string, audit: (id: string) => unknown) => {
        entry = audit(ROW.id);
        return ROW;
      }),
    };
    const view = await new RequestSupportExportHandler(repo as never).execute(
      new RequestSupportExportCommand({ userId: 'admin-1', level: AdminLevel.SUPER }, 'u1', ' ticket 12 '),
    );
    expect(repo.requestBySupport).toHaveBeenCalledWith('u1', expect.any(Function));
    expect(entry).toMatchObject({
      action: 'data_export.requested',
      targetType: 'user',
      targetId: 'u1',
      reason: 'ticket 12',
      after: { exportId: 'exp-9' },
      actor: { userId: 'admin-1', level: 'super' },
    });
    expect(view).toMatchObject({ id: 'exp-9', userId: 'u1', trigger: 'admin', status: 'pending' });
    expect(JSON.stringify(view)).not.toContain('asset-secret');

    const event = toAdminActionPerformedEvent(entry as never);
    expect(event.payload).toMatchObject({ service: 'operations', action: 'data_export.requested' });
    expect(event.source).toBe('operations-service');
  });

  it("lists a user's requests for support", async () => {
    const repo = { listByUser: jest.fn().mockResolvedValue([ROW]) };
    const page = await new ListUserExportsHandler(repo as never).execute(new ListUserExportsQuery('u1'));
    expect(repo.listByUser).toHaveBeenCalledWith('u1', 50);
    expect(page.items[0]).toMatchObject({ id: 'exp-9', trigger: 'admin' });
  });

  it('a blank reason is REASON_REQUIRED', async () => {
    const commandBus = { execute: jest.fn() };
    const controller = new AdminDataExportsController(commandBus as never, {} as never);
    const admin = { userId: 'a', roles: [], isPlatformAdmin: true, adminLevel: AdminLevel.SUPER };
    await expect(controller.request(admin, { userId: 'u1', reason: '   ' })).rejects.toBeInstanceOf(BadRequestException);
    expect(commandBus.execute).not.toHaveBeenCalled();
  });
});
