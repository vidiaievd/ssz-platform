import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aliasIdsOf,
  currentAddress,
  currentFlags,
  currentTargets,
  planAddressChange,
  readAddressChange,
} from '../dist/index.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const K1 = 'nb:passive.s-form';
const K2 = 'nb:passive.bli-form';
const K3 = 'nb:passive.choice';

const rule = (atomId, extra = {}) => ({ atomType: 'grammar_rule_atom', atomId, role: 'focus', ...extra });
const at = (day) => new Date(`2026-12-${day}T10:00:00.000Z`);
const change = (from, to, reason, day) => ({ from, to, reason, changedAt: at(day) });

test('an id without an alias is left as it is', () => {
  for (const target of [rule(A), rule(K1), rule(K1, { courseAtomId: A })]) {
    assert.equal(currentAddress(target, new Map()), target);
  }
});

test('a course atom goes to its key and stays beside it', () => {
  assert.deepEqual(currentAddress(rule(A), new Map([[A, K1]])), rule(K1, { courseAtomId: A }));
});

test('a replaced key goes to its successor; it is no course atom', () => {
  assert.deepEqual(currentAddress(rule(K1), new Map([[K1, K2]])), rule(K2));
  assert.deepEqual(
    currentAddress(rule(K1, { courseAtomId: A }), new Map([[K1, K2]])),
    rule(K2, { courseAtomId: A }),
  );
});

test('an attempt opened under a key follows its course atom: relinked, unlinked', () => {
  const opened = rule(K1, { courseAtomId: A });
  assert.deepEqual(currentAddress(opened, new Map([[A, K2]])), rule(K2, { courseAtomId: A }));
  assert.deepEqual(currentAddress(opened, new Map([[A, null]])), rule(A));
});

test('words and sounds are never looked up or moved', () => {
  const word = { atomType: 'vocabulary_item', atomId: A, role: 'focus' };
  assert.deepEqual(aliasIdsOf([word, rule(K1, { courseAtomId: B })]), [K1, B]);
  assert.equal(currentAddress(word, new Map([[A, K1]])), word);
});

test('two old ids of one fact are one target, focus first', () => {
  const aliases = new Map([[A, K1], [B, K1]]);
  assert.deepEqual(currentTargets([rule(A, { role: 'context' }), rule(B)], aliases), [
    rule(K1, { courseAtomId: B }),
  ]);
});

test('two flags of one fact are one, in the targets if either was', () => {
  const flag = (atomId, inExerciseTargets) => ({ atomType: 'grammar_rule_atom', atomId, inExerciseTargets });
  assert.deepEqual(currentFlags([flag(K1, false), flag(A, true)], new Map([[A, K1]])), [
    { ...flag(K1, true), courseAtomId: A },
  ]);
});

test('a payload is read only when its ids fit its reason', () => {
  const changedAt = '2026-12-22T10:00:00.000Z';
  const ok = [
    { from: A, to: K1, reason: 'linked', changedAt },
    { from: A, to: K2, reason: 'relinked', changedAt },
    { from: A, to: null, reason: 'unlinked', changedAt },
    { from: K1, to: K2, reason: 'replaced', changedAt },
  ];
  for (const payload of ok) {
    assert.deepEqual(readAddressChange(payload), { ...payload, changedAt: new Date(changedAt) });
  }
  const bad = [
    null,
    {},
    { ...ok[0], from: '' },
    { ...ok[0], from: K2 },
    { ...ok[0], to: B },
    { ...ok[0], to: null },
    { ...ok[2], to: K1 },
    { ...ok[2], from: K1 },
    { ...ok[3], from: A },
    { ...ok[3], to: K1 },
    { ...ok[0], reason: 'moved' },
    { ...ok[0], changedAt: 'yesterday' },
    { ...ok[0], changedAt: undefined },
  ];
  for (const payload of bad) assert.equal(readAddressChange(payload), null, JSON.stringify(payload));
});

test('linked and replaced move the knowledge, relinked and unlinked do not', () => {
  const plan = (...args) => planAddressChange(...args);
  assert.deepEqual(plan(change(A, K1, 'linked', 10), null, null), {
    alias: { toId: K1, changedAt: at(10) }, repoint: false, moveTo: K1, restoreHidden: false,
  });
  assert.deepEqual(plan(change(K1, K2, 'replaced', 10), null, null), {
    alias: { toId: K2, changedAt: at(10) }, repoint: true, moveTo: K2, restoreHidden: false,
  });
  const linked = { toId: K1, changedAt: at(10) };
  assert.deepEqual(plan(change(A, K2, 'relinked', 11), linked, null), {
    alias: { toId: K2, changedAt: at(11) }, repoint: false, moveTo: null, restoreHidden: false,
  });
  assert.deepEqual(plan(change(A, null, 'unlinked', 11), linked, null), {
    alias: { toId: null, changedAt: at(11) }, repoint: false, moveTo: null, restoreHidden: true,
  });
});

test('a link to a key replaced meanwhile goes to the successor', () => {
  const plan = planAddressChange(change(A, K1, 'linked', 10), null, { toId: K2, changedAt: at(12) });
  assert.equal(plan.alias.toId, K2);
  assert.equal(plan.moveTo, K2);
});

test('a late link keeps the newer alias and moves what the relink left behind', () => {
  const plan = planAddressChange(change(A, K1, 'linked', 10), { toId: K3, changedAt: at(11) }, null);
  assert.deepEqual(plan, { alias: null, repoint: false, moveTo: K1, restoreHidden: false });
});

test('a late link after an unlink does nothing', () => {
  const plan = planAddressChange(change(A, K1, 'linked', 10), { toId: null, changedAt: at(11) }, null);
  assert.deepEqual(plan, { alias: null, repoint: false, moveTo: null, restoreHidden: false });
});

test('a late unlink does not undo a newer link', () => {
  const plan = planAddressChange(change(A, null, 'unlinked', 10), { toId: K1, changedAt: at(11) }, null);
  assert.deepEqual(plan, { alias: null, repoint: false, moveTo: null, restoreHidden: false });
});
