// The package exports only an ESM entry, which this CommonJS jest cannot resolve.
jest.mock(
  '@ssz/contracts',
  () => ({
    settleMessage: (ch: { ack(m: unknown): void; nack(m: unknown, a?: boolean, r?: boolean): void }, m: unknown, how: string) =>
      how === 'ack' ? ch.ack(m) : ch.nack(m, false, how === 'requeue'),
    userDataExportSection: (service: string, userId: string, content: object) => ({
      service,
      formatVersion: 1,
      userId,
      generatedAt: 'now',
      ...content,
    }),
  }),
  { virtual: true },
);

import { ExportUserDataHandler } from './export-user-data.handler.js';
import { ExportUserDataQuery } from './export-user-data.query.js';

describe('ExportUserDataHandler', () => {
  it("wraps the reader's rows into content's section", async () => {
    const reader = {
      read: jest.fn().mockResolvedValue({ sections: { words: [{ word: 'hus' }] }, assets: [] }),
    };
    const handler = new ExportUserDataHandler(reader);

    const section = await handler.execute(new ExportUserDataQuery('u1'));

    expect(reader.read).toHaveBeenCalledWith('u1');
    expect(section).toEqual({
      service: 'content',
      formatVersion: 1,
      userId: 'u1',
      generatedAt: 'now',
      sections: { words: [{ word: 'hus' }] },
      assets: [],
    });
  });
});
