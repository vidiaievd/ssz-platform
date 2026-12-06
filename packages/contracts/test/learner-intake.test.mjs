// Runs on the built package (`npm test` builds first) with node's own test runner — no extra dependencies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkLearnerGoal,
  checkLearnerGoals,
  checkLearnerInterests,
  examsFor,
  LEARNER_GOALS,
  orderOfInterests,
  OWN_INTEREST,
  splitInterests,
} from '../dist/index.js';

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

test('goals of a language: at least one, none twice, each with its own detail (П-22)', () => {
  assert.deepEqual(checkLearnerGoals('nb', []), { problem: 'GOALS_REQUIRED', index: null });
  assert.equal(
    checkLearnerGoals('nb', [{ goal: 'work', goalDetail: 'it' }, { goal: 'life' }, { goal: 'exam', goalDetail: 'norskproven_b1_b2' }]),
    null,
  );
  assert.deepEqual(checkLearnerGoals('nb', [{ goal: 'life' }, { goal: 'life' }]), { problem: 'GOAL_REPEATED', index: 1 });
  assert.deepEqual(checkLearnerGoals('nb', [{ goal: 'life' }, { goal: 'exam' }]), { problem: 'GOAL_DETAIL_REQUIRED', index: 1 });
});

test('interests: three main ones with the own one, extra ones without a limit (П-22б)', () => {
  const extraAll = ['news', 'sport', 'cooking', 'culture', 'nature', 'books', 'family'];
  assert.equal(checkLearnerInterests({ interests: ['work', 'travel', 'technology'], extraInterests: extraAll, interestNote: 'fjell', interestNoteExtra: true }), null);
  assert.deepEqual(
    checkLearnerInterests({ interests: ['work', 'travel', 'technology'], extraInterests: [], interestNote: 'fjell' }),
    { problem: 'INTERESTS_TOO_MANY', field: 'interests' },
  );
  assert.equal(checkLearnerInterests({ interests: ['work', 'travel'], extraInterests: [], interestNote: 'fjell' }), null);
  assert.deepEqual(
    checkLearnerInterests({ interests: ['work'], extraInterests: ['work'] }),
    { problem: 'INTEREST_REPEATED', field: 'extraInterests' },
  );
  assert.deepEqual(checkLearnerInterests({ interests: [], extraInterests: ['golf'] }), { problem: 'INTERESTS_UNKNOWN', field: 'extraInterests' });
  assert.deepEqual(
    checkLearnerInterests({ interests: [], extraInterests: [], interestNote: 'x'.repeat(41) }),
    { problem: 'INTEREST_NOTE_TOO_LONG', field: 'interestNote' },
  );
});

test('the order of choices splits into main and extra and reads back the same', () => {
  const split = splitInterests(['travel', OWN_INTEREST, 'news', 'sport', 'news']);
  assert.deepEqual(split, { interests: ['travel', 'news'], extraInterests: ['sport'], interestNoteExtra: false });
  assert.deepEqual(splitInterests(['a', 'b', 'c', OWN_INTEREST]).interestNoteExtra, true);
  assert.deepEqual(orderOfInterests({ ...split, interestNote: 'fjell' }), ['travel', 'news', OWN_INTEREST, 'sport']);
  assert.deepEqual(orderOfInterests({ ...split, interestNote: '' }), ['travel', 'news', 'sport']);
});
