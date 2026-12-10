import { dictionaryVariants } from './dictionary-variants.js';

// Plan 91, 1.8-146 / 1.8-150: a word said on its own is the dictionary word, not a name or an
// abbreviation spelt the same. Rows as NB Uttale (østnorsk) has them.

const BI = [
  { wordform: 'BI', nofabet: 'B EE2 II3', pos: 'PM|group|ORG' },
  { wordform: 'Bi', nofabet: 'B II1', pos: 'PM|person|FIR|FEM' },
  { wordform: 'bi', nofabet: 'B II1', pos: 'AB' },
  { wordform: 'bi', nofabet: 'B II1', pos: 'VB' },
];

describe('dictionaryVariants', () => {
  it('drops an abbreviation read letter by letter when the word has another row (bi, not «be-i»)', () => {
    expect(dictionaryVariants(BI).map((v) => v.wordform)).toEqual(['bi', 'bi']);
  });

  it('keeps an abbreviation that is the only reading (tv)', () => {
    const tv = [{ wordform: 'TV', nofabet: 'T EE2 V EE3', pos: 'NN' }];
    expect(dictionaryVariants(tv)).toEqual(tv);
  });

  it('keeps the abbreviation-like rows the lexicon writes in lowercase (tv, pc)', () => {
    const tv = [
      { wordform: 'TV', nofabet: 'T EE2 V EE3', pos: 'NN' },
      { wordform: 'tv', nofabet: 'T EE2 V EE3', pos: 'NN' },
    ];
    expect(dictionaryVariants(tv).map((v) => v.wordform)).toEqual(['tv']);
  });

  it('drops a name with another sound that agrees in toneme: kinn keeps its kj (1.8-150)', () => {
    const kinn = [
      { wordform: 'Kinn', nofabet: 'K IH1 N', pos: 'PM|person|SUR' },
      { wordform: 'Kinn', nofabet: 'KJ IH1 N', pos: 'PM|place|GEO' },
      { wordform: 'kinn', nofabet: 'KJ IH1 N', pos: 'NN' },
    ];
    expect(dictionaryVariants(kinn)).toEqual([{ wordform: 'kinn', nofabet: 'KJ IH1 N', pos: 'NN' }]);
  });

  it('drops the short-vowel name beside a long-vowel word (Fin / fin)', () => {
    const fin = [
      { wordform: 'Fin', nofabet: 'F IH1 N', pos: 'PM|person|FIR' },
      { wordform: 'fin', nofabet: 'F II1 N', pos: 'JJ' },
    ];
    expect(dictionaryVariants(fin).map((v) => v.nofabet)).toEqual(['F II1 N']);
  });

  it('keeps a name whose toneme differs: Anna 1 beside anna 2 stays ambiguous', () => {
    const anna = [
      { wordform: 'Anna', nofabet: 'AH1 N AH0', pos: 'PM|person|FIR|FEM' },
      { wordform: 'anna', nofabet: 'AH2 N AH0', pos: 'PN' },
    ];
    expect(dictionaryVariants(anna)).toEqual(anna);
  });

  it('drops a name stressed last beside a word with a toneme: Andre beside andre (1.8-152)', () => {
    const andre = [
      { wordform: 'Andre', nofabet: 'AH0 N D R EE1', pos: 'PM|person|FIR|MAS' },
      { wordform: 'andre', nofabet: 'AH2 N D R AX0', pos: 'PN' },
    ];
    expect(dictionaryVariants(andre)).toEqual([andre[1]]);
  });

  it('keeps a name that is the only reading (Oslo)', () => {
    const oslo = [{ wordform: 'Oslo', nofabet: 'OH2 S L OH0', pos: 'PM|place|GEO' }];
    expect(dictionaryVariants(oslo)).toEqual(oslo);
  });

  it('takes a row without a form as lowercase', () => {
    const rows = [{ nofabet: 'KJ IH1 N', pos: 'NN' }, { wordform: 'Kinn', nofabet: 'K IH1 N', pos: 'PM' }];
    expect(dictionaryVariants(rows)).toEqual([{ nofabet: 'KJ IH1 N', pos: 'NN' }]);
  });

  it('leaves no variant out of an empty read', () => {
    expect(dictionaryVariants([])).toEqual([]);
  });
});
