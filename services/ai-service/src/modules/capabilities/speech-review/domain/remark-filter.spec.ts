import type { ComparedWord } from './compare-hearings.js';
import { ruleOnRemark } from './remark-filter.js';

// Plan 104, К3; §7 rule 1.

/** `word` heard by both, `word/other` heard differently, `word/` heard by one only. */
const words = (text: string): ComparedWord[] =>
  text.split(' ').map((w) => {
    const [heard, other] = w.split('/');
    return { text: heard!, agreed: other === undefined, other: other || null };
  });
const rule = (fragment: string, suggestion: string | null, answer: string, language = 'nb') =>
  ruleOnRemark({ fragment, suggestion }, words(answer), language);

describe('ruleOnRemark', () => {
  it('keeps a remark on words both recognizers heard, in the transcript’s own spelling', () => {
    expect(rule('i går jeg prøvde', 'i går prøvde jeg', 'I går jeg prøvde en ny versjon')).toEqual({ kind: 'kept', fragment: 'I går jeg prøvde' });
    expect(rule('«I går, jeg»', 'I går har jeg', 'I går jeg prøvde')).toEqual({ kind: 'kept', fragment: 'I går jeg' });
  });

  it('drops one that touches a word heard differently, wherever in the quotation', () => {
    expect(rule('jeg jobbet', 'jobbet jeg', 'i går jeg jobbet/jobbe her').kind).toBe('contested');
    expect(rule('{jobbe | jobbet} her', 'jobbet her', 'jeg jobbet/jobbe her').kind).toBe('contested');
  });

  it('takes the place where the same words were heard by both, if there is one', () => {
    expect(rule('jeg har', 'har jeg', 'jeg/vi har sett at i dag jeg har tid').kind).toBe('kept');
  });

  it('drops a quotation the answer does not have', () => {
    expect(rule('jeg prøvde i går', 'i går prøvde jeg', 'i går jeg prøvde').kind).toBe('not_in_answer');
    expect(rule('…', null, 'i går jeg prøvde').kind).toBe('not_in_answer');
  });

  it('drops one that offers no correction', () => {
    // Both recognizers heard «avsnitt» as «av smitt», and the model called it meaningless.
    expect(rule('ikke lange av smitt', null, 'bruk kulepunkter ikke lange av smitt').kind).toBe('no_correction');
    expect(rule('ikke lange av smitt', ' – ', 'bruk kulepunkter ikke lange av smitt').kind).toBe('no_correction');
  });

  it.each([
    ['a word missing at the end of the quotation', 'jobber', 'jobber på', 'jeg jobber på/ Oslo', 'contested'],
    ['a word missing before it', 'Oslo', 'i Oslo', 'jeg bor i/ Oslo', 'contested'],
    ['a gap quoted from both sides, something heard in it by one', 'bor Oslo', 'bor i Oslo', 'jeg bor i/ Oslo', 'not_in_answer'],
    ['a gap quoted from both sides, nothing heard in it', 'bor Oslo', 'bor i Oslo', 'jeg bor Oslo', 'kept'],
    ['a word missing at the very end of the answer', 'følger', 'følger med', 'det er noe vi følger', 'kept'],
    ['a stretch heard differently beside words that only change form', 'jobber', 'jobbet', 'i fjor jobber der/her', 'kept'],
  ])('%s', (_what, fragment, suggestion, answer, kind) => {
    expect(rule(fragment, suggestion, answer).kind).toBe(kind);
  });

  it.each([
    ['og / å', 'liker og svømme', 'liker å svømme'],
    ['a compound written apart', 'kunde service', 'kundeservice'],
    ['-tion- / -sjon-', 'relations databaser', 'relasjonsdatabaser'],
    ['-ssion / -sjon', 'diskussion', 'diskusjon'],
    ['capitals and commas', 'i oslo', 'I Oslo,'],
    ['hver / vær', 'vær dag', 'hver dag'],
  ])('drops a correction that sounds the same: %s', (_what, fragment, suggestion) => {
    expect(rule(fragment, suggestion, `jeg ${fragment} her`).kind).toBe('sounds_the_same');
  });

  it('knows no words that sound alike in a language it has no list for', () => {
    expect(rule('og', 'å', 'og', 'en').kind).toBe('kept');
  });
});
