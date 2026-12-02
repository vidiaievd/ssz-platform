import { userDataExportSection, type UserDataService } from '@ssz/contracts';
import { MediaArchiveStoreHttp } from './media-archive-store.http.js';
import { UserDataSourceHttp } from './user-data-source.http.js';

const USER = '11111111-1111-4111-8111-111111111111';

function config(urls: Partial<Record<UserDataService, string | null>> = {}) {
  const values: Record<string, unknown> = {
    internalServiceToken: 'tok',
    dataExport: {
      serviceUrls: { learning: 'http://learning:3007/', notification: 'http://notification:3005', media: 'http://media:3004', ...urls },
      sectionTimeoutMs: 1000,
      pollIntervalMs: 1000,
      linkBaseUrl: 'http://web',
    },
  };
  return { get: (key: string) => values[key] };
}

const answer = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

describe('UserDataSourceHttp (plan 96, step 15)', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  it("calls the service's export route with its own token header", async () => {
    const section = userDataExportSection('learning', USER, { sections: { srsCards: [] }, assets: [] });
    fetchMock.mockResolvedValue(answer(section));

    expect(await new UserDataSourceHttp(config() as never).fetch('learning', USER, null)).toEqual(section);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`http://learning:3007/api/v1/internal/users/${USER}/export`);
    expect(init.headers).toMatchObject({ 'x-service-token': 'tok' });
  });

  it('adds the address where asked', async () => {
    fetchMock.mockResolvedValue(answer(userDataExportSection('notification', USER, { sections: {}, assets: [] })));

    await new UserDataSourceHttp(config() as never).fetch('notification', USER, 'a+b@example.test');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(new URL(String(url)).searchParams.get('email')).toBe('a+b@example.test');
    expect(init.headers).toMatchObject({ 'x-internal-token': 'tok' });
  });

  it.each([
    ['an error status', answer({}, 503)],
    ['something that is not a section', answer({ message: 'ok' })],
    ['sections that are not lists', answer({ service: 'learning', userId: USER, sections: { a: {} }, assets: [] })],
  ])('throws on %s', async (_label, res) => {
    fetchMock.mockResolvedValue(res);
    await expect(new UserDataSourceHttp(config() as never).fetch('learning', USER, null)).rejects.toThrow();
  });

  it('throws when the service has no URL configured', async () => {
    await expect(new UserDataSourceHttp(config() as never).fetch('ai', USER, null)).rejects.toThrow('no URL configured for ai');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('MediaArchiveStoreHttp (plan 96, step 15)', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());
  const store = () => new MediaArchiveStoreHttp(config() as never);

  it('posts the zip as the body', async () => {
    fetchMock.mockResolvedValue(answer({ assetId: 'zip-1', sizeBytes: 4, created: true }));
    const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

    expect(await store().store(USER, 'exp-1', 'a.zip', zip)).toEqual({ assetId: 'zip-1', sizeBytes: 4 });

    const [url, init] = fetchMock.mock.calls[0]!;
    const u = new URL(String(url));
    expect(u.pathname).toBe('/api/v1/internal/media/data-exports');
    expect(Object.fromEntries(u.searchParams)).toEqual({ ownerId: USER, exportId: 'exp-1', filename: 'a.zip' });
    expect(init.headers).toMatchObject({ 'content-type': 'application/zip', 'x-internal-token': 'tok' });
    expect(Buffer.from(init.body as Uint8Array).equals(zip)).toBe(true);
  });

  it('signs through playback; a file left out of the answer is gone', async () => {
    fetchMock.mockResolvedValueOnce(answer([{ id: 'rec-1', url: 'https://s3/x', expiresAt: 'e' }]));
    expect(await store().sign('rec-1')).toEqual({ url: 'https://s3/x', expiresAt: 'e' });
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ ids: ['rec-1'] });

    fetchMock.mockResolvedValueOnce(answer([]));
    expect(await store().sign('rec-1')).toBeNull();
  });

  it('discard treats 404 as done', async () => {
    fetchMock.mockResolvedValue(answer({}, 404));
    await expect(store().discard('zip-1', USER)).resolves.toBeUndefined();
    fetchMock.mockResolvedValue(answer({}, 500));
    await expect(store().discard('zip-1', USER)).rejects.toThrow('HTTP 500');
  });
});
