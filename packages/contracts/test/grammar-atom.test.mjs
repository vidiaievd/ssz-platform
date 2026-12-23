import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG_ATOM_KEY_MAX_LENGTH, isCatalogAtomKey } from '../dist/index.js';

test('a catalogue key is <language>:<topic>.<atom>', () => {
  assert.equal(isCatalogAtomKey('nb:passive.s-form'), true);
  assert.equal(isCatalogAtomKey('en:tense.present-perfect'), true);
});

test('a sound, a uuid and a broken key are not catalogue keys', () => {
  for (const value of [
    'nb:kj',
    '3f2b8c1e-9d4a-5b6c-8e7f-0a1b2c3d4e5f',
    'nb:passive.s-form.extra',
    'NB:passive.s-form',
    'passive.s-form',
    '',
    null,
  ]) {
    assert.equal(isCatalogAtomKey(value), false, String(value));
  }
});

test('a key is no longer than the teacher mark accepts', () => {
  const key = `nb:topic.${'a'.repeat(CATALOG_ATOM_KEY_MAX_LENGTH)}`;
  assert.equal(isCatalogAtomKey(key), false);
});
