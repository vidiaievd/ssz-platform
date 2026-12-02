import {
  archiveAccess,
  archiveExpiresAt,
  archiveFilename,
  countsForLimit,
  nextAllowedAt,
} from './data-export.js';

const NOW = new Date('2026-12-02T12:00:00Z');

describe('data export rules (plan 96, step 15)', () => {
  it('nothing asked before → open now', () => {
    expect(nextAllowedAt(null, NOW)).toBeNull();
  });

  it('asked 10 days ago → open again 30 days after that request', () => {
    const at = nextAllowedAt({ requestedAt: new Date('2026-11-22T12:00:00Z') }, NOW);
    expect(at?.toISOString()).toBe('2026-12-22T12:00:00.000Z');
  });

  it('asked 30 days ago or more → open now', () => {
    expect(nextAllowedAt({ requestedAt: new Date('2026-11-02T12:00:00Z') }, NOW)).toBeNull();
    expect(nextAllowedAt({ requestedAt: new Date('2026-10-01T00:00:00Z') }, NOW)).toBeNull();
  });

  it('only a failure leaves the limit untouched', () => {
    expect(countsForLimit('failed')).toBe(false);
    for (const s of ['pending', 'collecting', 'ready', 'expired'] as const) expect(countsForLimit(s)).toBe(true);
  });

  it('an archive lives seven days', () => {
    expect(archiveExpiresAt(NOW).toISOString()).toBe('2026-12-09T12:00:00.000Z');
  });

  it.each([
    ['pending', null, 'not_ready'],
    ['collecting', null, 'not_ready'],
    ['failed', null, 'not_ready'],
    ['expired', '2026-12-09T00:00:00Z', 'expired'],
    ['ready', '2026-12-09T00:00:00Z', 'ok'],
    // The hourly pass has not flipped it yet: the date decides.
    ['ready', '2026-12-02T11:59:59Z', 'expired'],
    ['ready', null, 'expired'],
  ] as const)('%s until %s → %s', (status, expiresAt, access) => {
    expect(archiveAccess({ status, expiresAt: expiresAt ? new Date(expiresAt) : null }, NOW)).toBe(access);
  });

  it('names the file by its day', () => {
    expect(archiveFilename(NOW)).toBe('ssz-data-export-2026-12-02.zip');
  });
});
