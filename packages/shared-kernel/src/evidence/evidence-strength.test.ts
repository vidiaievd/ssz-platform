import { describe, expect, it } from 'vitest';

import { BY_TEMPLATE as SKILLS_BY_TEMPLATE } from '../skills/by-template.js';
import {
  ADVISORY_CONFIRMED,
  clampByEvidence,
  evidenceStrength,
  hasTemplateRow,
  ratingRank,
} from './evidence-strength.js';

describe('evidenceStrength', () => {
  describe('the answer form, when the template can describe it', () => {
    it('lets free typing reach the top — nothing narrowed the options', () => {
      expect(evidenceStrength({ answerForm: { mode: 'free', bankSize: null, wordsConsumed: false } }))
        .toEqual({ successCap: 'EASY', failureFloor: 'HARD' });
    });

    it('holds a bank of five to GOOD — the word was on screen', () => {
      expect(evidenceStrength({ answerForm: { mode: 'bank', bankSize: 5, wordsConsumed: true } }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'AGAIN' });
    });

    it('holds a bank of two to HARD — that is a coin toss', () => {
      expect(evidenceStrength({ answerForm: { mode: 'bank', bankSize: 2, wordsConsumed: false } })
        .successCap).toBe('HARD');
    });

    it('holds a bank of three to HARD, and four to GOOD', () => {
      const three = { mode: 'bank', bankSize: 3, wordsConsumed: false } as const;
      const four = { mode: 'bank', bankSize: 4, wordsConsumed: false } as const;
      expect(evidenceStrength({ answerForm: three }).successCap).toBe('HARD');
      expect(evidenceStrength({ answerForm: four }).successCap).toBe('GOOD');
    });

    it('reads the form over the template code', () => {
      // word_bank_gap_fill absorbed fill_in_blank, so the same template covers both
      // choosing and typing. If the code won, one of the two would be rated wrongly.
      const typed = evidenceStrength({
        templateCode: 'word_bank_gap_fill',
        answerForm: { mode: 'free', bankSize: null, wordsConsumed: false },
      });
      const chosen = evidenceStrength({
        templateCode: 'word_bank_gap_fill',
        answerForm: { mode: 'bank', bankSize: 5, wordsConsumed: true },
      });
      expect(typed.successCap).toBe('EASY');
      expect(chosen.successCap).toBe('GOOD');
    });

    it('rates an inflection table from a bank by its form, not its row (plan 69, IT-X3)', () => {
      // The row is the typing half; the engine sends the bank's form, which wins. Forms are
      // reusable, so the last cell faces the whole bank.
      const bank = (bankSize: number) =>
        ({ mode: 'bank', bankSize, wordsConsumed: false }) as const;
      expect(evidenceStrength({ templateCode: 'inflection_table', answerForm: bank(7), gapPosition: 7 }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'AGAIN' });
      expect(evidenceStrength({ templateCode: 'inflection_table', answerForm: bank(3) }).successCap)
        .toBe('HARD');
      expect(
        evidenceStrength({
          templateCode: 'inflection_table',
          answerForm: { mode: 'free', bankSize: null, wordsConsumed: false },
        }),
      ).toEqual({ successCap: 'EASY', failureFloor: 'HARD' });
    });
  });

  describe('the bank decaying across a block (plan 36 §B.3)', () => {
    const spent = (bankSize: number) =>
      ({ mode: 'bank', bankSize, wordsConsumed: true }) as const;

    it('gives way as the bank is spent — five words over five gaps', () => {
      // By the last gap there is one word left and one place to put it. That is not
      // recall, and it used to earn the same interval as the first gap.
      const caps = [1, 2, 3, 4, 5].map(
        (gapPosition) => evidenceStrength({ answerForm: spent(5), gapPosition }).successCap,
      );
      expect(caps).toEqual(['GOOD', 'GOOD', 'HARD', 'HARD', 'HARD']);
    });

    it('does not decay when words may be reused', () => {
      // Nothing is spent, so the tenth gap faces the same bank as the first.
      const reusable = { mode: 'bank', bankSize: 6, wordsConsumed: false } as const;
      expect(evidenceStrength({ answerForm: reusable, gapPosition: 6 }).successCap).toBe('GOOD');
    });

    it('does not decay free typing — there is no bank to spend', () => {
      const typed = { mode: 'free', bankSize: null, wordsConsumed: true } as const;
      expect(evidenceStrength({ answerForm: typed, gapPosition: 9 }))
        .toEqual({ successCap: 'EASY', failureFloor: 'HARD' });
    });

    it('reads the whole bank when there is no position to place the gap in', () => {
      // Attempts not graded gap by gap report no position, and must rate as before.
      expect(evidenceStrength({ answerForm: spent(5) }).successCap).toBe('GOOD');
      expect(evidenceStrength({ answerForm: spent(5), gapPosition: null }).successCap).toBe('GOOD');
    });

    it('never lets a failure off the floor, however narrow the bank', () => {
      // Getting it wrong with two words left is the strongest signal of not knowing
      // in the whole scale. The decay must not soften that.
      expect(evidenceStrength({ answerForm: spent(5), gapPosition: 5 }).failureFloor).toBe('AGAIN');
    });
  });

  describe('the template, for the types that have no form to report', () => {
    it.each([
      ['short_answer', 'EASY', 'HARD'],
      ['writing_task', 'EASY', 'HARD'],
      ['translate_to_target', 'EASY', 'HARD'],
      ['fill_in_blank', 'EASY', 'HARD'],
      ['error_correction', 'EASY', 'HARD'],
      ['translate_from_target', 'GOOD', 'HARD'],
      ['multiple_choice', 'GOOD', 'AGAIN'],
      ['multiple_choice_group', 'GOOD', 'AGAIN'],
      ['word_bank_fill', 'GOOD', 'AGAIN'],
      ['sentence_schema', 'GOOD', 'AGAIN'],
      ['sort_into_buckets', 'GOOD', 'AGAIN'],
      ['highlight_in_text', 'GOOD', 'AGAIN'],
      ['dictation', 'EASY', 'AGAIN'],
      ['inflection_table', 'EASY', 'HARD'],
      ['match_pairs', 'HARD', 'AGAIN'],
      ['text_order', 'HARD', 'AGAIN'],
      ['minimal_pairs', 'HARD', 'AGAIN'],
    ])('rates %s up to %s and down to %s', (templateCode, successCap, failureFloor) => {
      expect(evidenceStrength({ templateCode })).toEqual({ successCap, failureFloor });
    });

    it('covers all twelve types of the audit', () => {
      // The point of a separate plan: one table, settled once, rather than the same
      // question reopened inside twelve per-type plans.
      const audited = [
        'short_answer', 'fill_in_blank', 'multiple_choice', 'match_pairs',
        'writing_task', 'sentence_schema', 'word_bank_fill', 'translate_to_target',
        'multiple_choice_group', 'text_order', 'error_correction', 'translate_from_target',
      ];
      const unclamped = audited.filter(
        (code) =>
          evidenceStrength({ templateCode: code }).successCap === 'EASY' &&
          evidenceStrength({ templateCode: code }).failureFloor === 'AGAIN',
      );
      expect(unclamped).toEqual([]);
    });

    it('owes a row to every type of the skills table but the one that reports its form', () => {
      // `dictation` rates at the fallback's value by decision (plan 68), so the table above
      // cannot see its row go missing; this can. `word_bank_gap_fill` sends `answerForm`.
      const missing = Object.keys(SKILLS_BY_TEMPLATE).filter((code) => !hasTemplateRow(code));
      expect(missing).toEqual(['word_bank_gap_fill']);
    });
  });

  describe('a lowered delivery (plan 66, Q2-B)', () => {
    it('drops the ceiling of sort_into_buckets one step and leaves the floor', () => {
      expect(evidenceStrength({ templateCode: 'sort_into_buckets', lowered: true }))
        .toEqual({ successCap: 'HARD', failureFloor: 'AGAIN' });
    });

    it('drops the ceiling of highlight_in_text one step and leaves the floor (plan 67)', () => {
      expect(evidenceStrength({ templateCode: 'highlight_in_text', lowered: true }))
        .toEqual({ successCap: 'HARD', failureFloor: 'AGAIN' });
    });

    it('drops the ceiling of dictation from strong to medium and leaves the floor (plan 68)', () => {
      expect(evidenceStrength({ templateCode: 'dictation', lowered: true }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'AGAIN' });
    });

    it('drops the ceiling of a typed inflection_table to medium when the first letter is shown (plan 69, Q3-A)', () => {
      expect(evidenceStrength({ templateCode: 'inflection_table', lowered: true }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'HARD' });
    });

    it('never drops a ceiling below HARD', () => {
      expect(evidenceStrength({ templateCode: 'match_pairs', lowered: true }).successCap).toBe('HARD');
    });

    it('lowers a strong form too, and keeps its floor', () => {
      expect(evidenceStrength({ templateCode: 'short_answer', lowered: true }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'HARD' });
    });

    it('changes nothing when absent or false — every older event', () => {
      for (const lowered of [undefined, null, false]) {
        expect(evidenceStrength({ templateCode: 'sort_into_buckets', lowered }))
          .toEqual({ successCap: 'GOOD', failureFloor: 'AGAIN' });
      }
    });
  });

  describe('what the scale must not touch', () => {
    it('clamps nothing for an unknown template', () => {
      // A new type rates as it does today until its plan adds a row. Silence must
      // mean "unchanged", never "guessed at".
      expect(evidenceStrength({ templateCode: 'some_future_type' }))
        .toEqual({ successCap: 'EASY', failureFloor: 'AGAIN' });
    });

    it('clamps nothing when neither form nor template is known', () => {
      // Events published before plan 35 §5.4 carry neither, and must keep rating
      // exactly as they did — the scale is additive, not a migration.
      expect(evidenceStrength({})).toEqual({ successCap: 'EASY', failureFloor: 'AGAIN' });
      expect(evidenceStrength({ answerForm: null, templateCode: null }))
        .toEqual({ successCap: 'EASY', failureFloor: 'AGAIN' });
    });
  });

  describe('a verdict a model reached (plan 79 §2.1)', () => {
    it('holds a typed answer to GOOD and keeps a failure off a lapse', () => {
      expect(evidenceStrength({ templateCode: 'translate_to_target', reviewedBy: 'ai' }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'HARD' });
    });

    it('reads an essay judged by a model as no more than HARD either way', () => {
      expect(evidenceStrength({ templateCode: 'writing_task', reviewedBy: 'ai' }))
        .toEqual({ successCap: 'HARD', failureFloor: 'HARD' });
    });

    it('never loosens what the form already narrowed', () => {
      // A bank of two caps at HARD and fails to AGAIN; the model lifts the floor only.
      expect(evidenceStrength({
        answerForm: { mode: 'bank', bankSize: 2, wordsConsumed: false },
        reviewedBy: 'ai',
      })).toEqual({ successCap: 'HARD', failureFloor: 'HARD' });
    });

    it('applies on top of a lowered delivery', () => {
      expect(evidenceStrength({ templateCode: 'error_correction', lowered: true, reviewedBy: 'ai' }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'HARD' });
    });

    it('clamps even a template with no row of its own', () => {
      expect(evidenceStrength({ templateCode: 'no_such_template', reviewedBy: 'ai' }))
        .toEqual({ successCap: 'GOOD', failureFloor: 'HARD' });
    });

    it('changes nothing for a teacher or for no reviewer', () => {
      const typed = { templateCode: 'translate_to_target' } as const;
      expect(evidenceStrength({ ...typed, reviewedBy: 'teacher' })).toEqual(evidenceStrength(typed));
      expect(evidenceStrength({ ...typed, reviewedBy: null })).toEqual(evidenceStrength(typed));
    });
  });

  describe('a rating the learner confirmed after a model suggested one (plan 91, 1.8-91)', () => {
    it("keeps a model's success ceiling and lets the learner's own lapse through", () => {
      expect(ADVISORY_CONFIRMED).toEqual({ successCap: 'GOOD', failureFloor: 'AGAIN' });
    });

    it('does not take the essay row: a person stands behind the rating', () => {
      expect(ADVISORY_CONFIRMED.successCap)
        .not.toBe(evidenceStrength({ templateCode: 'writing_task', reviewedBy: 'ai' }).successCap);
    });

    it('leaves every rating a self-rating may give as it is (EASY is refused there)', () => {
      for (const rating of ['GOOD', 'HARD', 'AGAIN'] as const) {
        expect(clampByEvidence(rating, ADVISORY_CONFIRMED)).toBe(rating);
      }
    });

    it('holds an EASY down to GOOD, should one ever arrive', () => {
      expect(clampByEvidence('EASY', ADVISORY_CONFIRMED)).toBe('GOOD');
    });

    it('cannot be changed by a consumer', () => {
      expect(Object.isFrozen(ADVISORY_CONFIRMED)).toBe(true);
    });
  });

  describe('clampByEvidence', () => {
    const bankOfFive = evidenceStrength({
      answerForm: { mode: 'bank', bankSize: 5, wordsConsumed: true },
    });
    const typed = evidenceStrength({
      answerForm: { mode: 'free', bankSize: null, wordsConsumed: false },
    });
    const unclamped = evidenceStrength({});

    it('brings a success down to the ceiling', () => {
      expect(clampByEvidence('EASY', bankOfFive)).toBe('GOOD');
    });

    it('leaves a success already under the ceiling alone', () => {
      expect(clampByEvidence('HARD', bankOfFive)).toBe('HARD');
      expect(clampByEvidence('GOOD', bankOfFive)).toBe('GOOD');
    });

    it('lifts a failure up to the floor', () => {
      expect(clampByEvidence('AGAIN', typed)).toBe('HARD');
    });

    it('leaves a failure alone where the floor is the bottom', () => {
      expect(clampByEvidence('AGAIN', bankOfFive)).toBe('AGAIN');
    });

    it('never promotes a success or demotes one into a lapse', () => {
      // The clamp only moves a rating toward the middle. A HARD must not become
      // EASY because the form was strong, and a GOOD must not become a lapse.
      expect(clampByEvidence('HARD', typed)).toBe('HARD');
      expect(clampByEvidence('GOOD', typed)).toBe('GOOD');
      for (const rating of ['AGAIN', 'HARD', 'GOOD', 'EASY'] as const) {
        expect(clampByEvidence(rating, unclamped)).toBe(rating);
      }
    });
  });

  describe('ratingRank', () => {
    it('orders the ratings so a ceiling and a floor mean something', () => {
      expect(ratingRank('AGAIN')).toBeLessThan(ratingRank('HARD'));
      expect(ratingRank('HARD')).toBeLessThan(ratingRank('GOOD'));
      expect(ratingRank('GOOD')).toBeLessThan(ratingRank('EASY'));
    });
  });
});
