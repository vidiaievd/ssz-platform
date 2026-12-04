// Runs on the built package (`npm test` builds first) with node's own test runner — no extra dependencies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLearnerGoal, examsFor, LEARNER_GOALS } from '../dist/index.js';

test('exams are listed per language, other last; a language without a list offers other only', () => {
  assert.deepEqual(examsFor('nb'), ['norskproven_a2_b1', 'norskproven_b1_b2', 'norskproven_c1', 'bergenstesten', 'other']);
  assert.equal(examsFor('en').at(-1), 'other');
  assert.deepEqual(examsFor('de'), ['other']);
});

test('goals without a detail take neither a detail nor a note', () => {
  for (const goal of ['life', 'study', 'personal']) {
    assert.equal(checkLearnerGoal({ language: 'nb', goal }), null);
    assert.equal(checkLearnerGoal({ language: 'nb', goal, goalDetail: 'it' }), 'GOAL_DETAIL_NOT_ALLOWED');
    assert.equal(checkLearnerGoal({ language: 'nb', goal, goalNote: 'x' }), 'GOAL_NOTE_NOT_ALLOWED');
  }
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'fun' }), 'GOAL_UNKNOWN');
  assert.equal(LEARNER_GOALS.length, 5);
});

test('an exam must be one of the language', () => {
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'exam' }), 'GOAL_DETAIL_REQUIRED');
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'exam', goalDetail: 'norskproven_b1_b2' }), null);
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'exam', goalDetail: 'ielts' }), 'GOAL_DETAIL_UNKNOWN');
  assert.equal(checkLearnerGoal({ language: 'de', goal: 'exam', goalDetail: 'other', goalNote: 'Goethe B1' }), null);
});

test('other needs a short note, a listed choice takes none', () => {
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'work', goalDetail: 'other' }), 'GOAL_NOTE_REQUIRED');
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'work', goalDetail: 'other', goalNote: '   ' }), 'GOAL_NOTE_REQUIRED');
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'work', goalDetail: 'other', goalNote: 'x'.repeat(60) }), null);
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'work', goalDetail: 'other', goalNote: 'x'.repeat(61) }), 'GOAL_NOTE_TOO_LONG');
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'work', goalDetail: 'it', goalNote: 'dev' }), 'GOAL_NOTE_NOT_ALLOWED');
  assert.equal(checkLearnerGoal({ language: 'nb', goal: 'work', goalDetail: 'it' }), null);
});
