// Runs on the built package (`npm test` builds first) with node's own test runner — no extra dependencies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settleMessage } from '../dist/index.js';

function channel(throws = false) {
  const calls = [];
  return {
    calls,
    ack: (m) => {
      if (throws) throw new Error('Channel closed');
      calls.push(['ack', m]);
    },
    nack: (m, allUpTo, requeue) => {
      if (throws) throw new Error('Channel closed');
      calls.push(['nack', m, allUpTo, requeue]);
    },
  };
}

test('acks, requeues and drops with the usual arguments', () => {
  const ch = channel();
  assert.equal(settleMessage(ch, 'm1', 'ack'), true);
  settleMessage(ch, 'm2', 'requeue');
  settleMessage(ch, 'm3', 'drop');
  assert.deepEqual(ch.calls, [['ack', 'm1'], ['nack', 'm2', false, true], ['nack', 'm3', false, false]]);
});

test('a closed channel is logged, never thrown (1.8-118)', () => {
  const warned = [];
  const logger = { warn: (m) => warned.push(m) };
  for (const how of ['ack', 'requeue', 'drop']) {
    assert.equal(settleMessage(channel(true), 'm', how, logger), false);
  }
  assert.equal(warned.length, 3);
  assert.match(warned[0], /could not ack.*Channel closed/);
});
