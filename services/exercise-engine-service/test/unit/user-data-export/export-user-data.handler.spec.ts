import { USER_DATA_EXPORT_FORMAT_VERSION } from '@ssz/contracts';
import { jest } from '@jest/globals';
import type { UserDataExportContent } from '@ssz/contracts';
import { ExportUserDataHandler } from '../../../src/modules/user-data-export/application/queries/export-user-data.handler.js';
import { ExportUserDataQuery } from '../../../src/modules/user-data-export/application/queries/export-user-data.query.js';

describe('ExportUserDataHandler', () => {
  it("wraps the reader's rows into exercise-engine's section", async () => {
    const reader = { read: jest.fn<(userId: string) => Promise<UserDataExportContent>>().mockResolvedValue({ sections: { profile: [{ displayName: 'Ola' }] }, assets: [] }) };
    const handler = new ExportUserDataHandler(reader);

    const section = await handler.execute(new ExportUserDataQuery('u1'));

    expect(reader.read).toHaveBeenCalledWith('u1');
    expect(section).toEqual({
      service: 'exercise-engine',
      formatVersion: USER_DATA_EXPORT_FORMAT_VERSION,
      userId: 'u1',
      generatedAt: expect.any(String),
      sections: { profile: [{ displayName: 'Ola' }] },
      assets: [],
    });
  });
});
