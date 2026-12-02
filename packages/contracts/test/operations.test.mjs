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
