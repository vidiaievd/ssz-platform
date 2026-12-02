// Runs on the built package (`npm test` builds first) with node's own test runner — no extra dependencies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXCHANGES,
  OPS_EVENT_TYPES,
  OPS_JOBS,
  USER_DATA_SERVICES,
  isKnownOpsJob,
  parseUserDataService,
  USER_DATA_EXPORT_FORMAT_VERSION,
  USER_DATA_EXPORT_TOKEN_HEADER,
  userDataExportPath,
  userDataExportSection,
} from '../dist/index.js';

test('twelve services hold user data, each once', () => {
  assert.equal(USER_DATA_SERVICES.length, 12);
  assert.equal(new Set(USER_DATA_SERVICES).size, 12);
});

test('parseUserDataService keeps known services and drops the rest', () => {
  assert.equal(parseUserDataService('exercise-engine'), 'exercise-engine');
  for (const value of ['operations', 'Auth', '', undefined, null, 3, ['auth']]) {
    assert.equal(parseUserDataService(value), null, String(value));
  }
});

test('the export path fills in the user and escapes it', () => {
  assert.equal(userDataExportPath('8a1c'), 'internal/users/8a1c/export');
  assert.equal(userDataExportPath('a/b'), 'internal/users/a%2Fb/export');
});

test('every reporting service but operations itself holds user data', () => {
  for (const service of Object.keys(OPS_JOBS)) {
    if (service === 'operations') continue;
    assert.ok(USER_DATA_SERVICES.includes(service), service);
  }
});

test('job names are snake_case and expect a positive interval', () => {
  for (const [service, jobs] of Object.entries(OPS_JOBS)) {
    for (const [job, { expectedEveryMinutes }] of Object.entries(jobs)) {
      assert.match(job, /^[a-z][a-z0-9_]*$/, `${service}.${job}`);
      assert.ok(expectedEveryMinutes > 0, `${service}.${job}`);
    }
  }
});

test('isKnownOpsJob answers only for a job of that service', () => {
  assert.equal(isKnownOpsJob('media', 'orphan_recordings'), true);
  assert.equal(isKnownOpsJob('content', 'orphan_recordings'), false);
  assert.equal(isKnownOpsJob('media', 'toString'), false);
  assert.equal(isKnownOpsJob('nobody', 'anything'), false);
});

test('report keys live under ops. and the service has its own exchange', () => {
  for (const key of Object.values(OPS_EVENT_TYPES)) assert.match(key, /^ops\./);
  assert.equal(EXCHANGES.OPERATIONS, 'operations.events');
});

test('every service has a token header for its export route', () => {
  assert.deepEqual(Object.keys(USER_DATA_EXPORT_TOKEN_HEADER).sort(), [...USER_DATA_SERVICES].sort());
  assert.equal(USER_DATA_EXPORT_TOKEN_HEADER.learning, 'x-service-token');
  assert.equal(USER_DATA_EXPORT_TOKEN_HEADER['user-profile'], 'x-service-token');
  assert.equal(USER_DATA_EXPORT_TOKEN_HEADER.content, 'x-internal-token');
});

test('userDataExportSection wraps what a reader gathered', () => {
  const section = userDataExportSection(
    'learning',
    'u1',
    { sections: { enrollments: [{ containerId: 'c1' }] }, assets: [] },
    new Date('2026-12-02T10:00:00Z'),
  );
  assert.deepEqual(section, {
    service: 'learning',
    formatVersion: USER_DATA_EXPORT_FORMAT_VERSION,
    userId: 'u1',
    generatedAt: '2026-12-02T10:00:00.000Z',
    sections: { enrollments: [{ containerId: 'c1' }] },
    assets: [],
  });
});

test('an erasure report says erased only when rows went, and drops zero counts', async () => {
  const { userErasedPayload } = await import('../dist/index.js');
  const now = new Date('2026-12-02T10:00:00Z');
  assert.deepEqual(userErasedPayload('learning', 'u1', { enrollments: 2, srs_cards: 0 }, now), {
    service: 'learning',
    userId: 'u1',
    erasedAt: '2026-12-02T10:00:00.000Z',
    outcome: 'erased',
    counts: { enrollments: 2 },
  });
  const empty = userErasedPayload('auth', 'u1', { users: 0 }, now);
  assert.equal(empty.outcome, 'nothing_to_erase');
  assert.deepEqual(empty.counts, {});
});

test('every user-data service and operations-service has its report exchange', async () => {
  const { OPS_REPORT_EXCHANGES } = await import('../dist/index.js');
  for (const service of [...USER_DATA_SERVICES, 'operations']) {
    assert.ok(Object.values(EXCHANGES).includes(OPS_REPORT_EXCHANGES[service]), service);
  }
  assert.equal(new Set(Object.values(OPS_REPORT_EXCHANGES)).size, 13);
});

test('a job report fills the defaults, never calls a failed run quiet and keeps one line of error', async () => {
  const { opsJobReport } = await import('../dist/index.js');
  const startedAt = new Date('2026-12-02T10:00:00Z');
  const finishedAt = new Date('2026-12-02T10:00:02Z');
  const ok = opsJobReport('media', 'orphan_content', { startedAt, finishedAt, quiet: true, summary: { scanned: 4, x: NaN } });
  assert.equal(ok.trigger, 'timer');
  assert.equal(ok.outcome, 'ok');
  assert.equal(ok.quiet, true);
  assert.deepEqual(ok.summary, { scanned: 4 });
  assert.match(ok.runId, /^[0-9a-f-]{36}$/);
  assert.equal(ok.finishedAt, '2026-12-02T10:00:02.000Z');
  assert.equal('mode' in ok, false);

  const failed = opsJobReport('ai', 'quota_reconcile', {
    startedAt,
    quiet: true,
    outcome: 'failed',
    error: 'db down\n    at Foo.bar (x.ts:1)',
    runId: 'r1',
    mode: 'apply',
  });
  assert.equal(failed.quiet, false);
  assert.equal(failed.error, 'db down');
  assert.equal(failed.runId, 'r1');
  assert.equal(failed.mode, 'apply');
});

test('the reporter holds back quiet runs within the interval, never throws', async () => {
  const { OpsJobReporter } = await import('../dist/index.js');
  const sent = [];
  const errors = [];
  let fail = false;
  const reporter = new OpsJobReporter(
    'content',
    async (type, payload) => {
      if (fail) throw new Error('broker down');
      sent.push([type, payload.job, payload.quiet]);
    },
    (m) => errors.push(m),
    60_000,
  );
  const at = (s) => new Date(Date.UTC(2026, 11, 2, 10, 0, s));
  const run = (s, quiet, outcome) => ({ startedAt: at(s), finishedAt: at(s), quiet, outcome });

  assert.equal(await reporter.report('content_cleanup', run(0, true)), true);
  assert.equal(await reporter.report('content_cleanup', run(10, true)), false);
  assert.equal(await reporter.report('content_share_expiry', run(10, true)), true);
  assert.equal(await reporter.report('content_cleanup', run(20, false)), true);
  assert.equal(await reporter.report('content_cleanup', run(30, true, 'failed')), true);
  fail = true;
  assert.equal(await reporter.report('content_cleanup', run(40, false)), false);
  assert.deepEqual(sent, [
    ['ops.job.reported', 'content_cleanup', true],
    ['ops.job.reported', 'content_share_expiry', true],
    ['ops.job.reported', 'content_cleanup', false],
    ['ops.job.reported', 'content_cleanup', false],
  ]);
  assert.equal(errors.length, 1);
});
