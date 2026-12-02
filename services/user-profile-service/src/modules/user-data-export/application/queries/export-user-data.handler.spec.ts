import { USER_DATA_EXPORT_FORMAT_VERSION } from '@ssz/contracts';
import { ExportUserDataHandler } from './export-user-data.handler.js';
import { ExportUserDataQuery } from './export-user-data.query.js';

describe('ExportUserDataHandler', () => {
  it("wraps the reader's rows into user-profile's section", async () => {
    const reader = {
      read: jest.fn().mockResolvedValue({
        sections: { profile: [{ displayName: 'Ola' }] },
        assets: [],
      }),
    };
    const handler = new ExportUserDataHandler(reader);

    const section = await handler.execute(new ExportUserDataQuery('u1'));

    expect(reader.read).toHaveBeenCalledWith('u1');
    expect(section).toEqual({
      service: 'user-profile',
      formatVersion: USER_DATA_EXPORT_FORMAT_VERSION,
      userId: 'u1',
      generatedAt: expect.any(String),
      sections: { profile: [{ displayName: 'Ola' }] },
      assets: [],
    });
  });
});
