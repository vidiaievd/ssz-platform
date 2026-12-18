import { LEXICON_OF_LANGUAGE, lookupKeys, variantsByWord } from './lexicon.mapper.js';

// Plan 88, step 4: one read of the lexicon per passage.

describe('lexicon mapper', () => {
  it('looks each word up once, lowercased', () => {
    expect(lookupKeys(['Jeg', 'bor', 'jeg', '', 'Fokuser'])).toEqual(['jeg', 'bor', 'fokuser']);
  });

  it('groups the rows by word in the order read, empty features left out', () => {
    const variants = variantsByWord([
      { wordKey: 'fokuser', wordform: 'fokuser', nofabet: 'F OO1 K UH0 S AX0 R', pos: 'NN', feats: 'PLU|IND' },
      { wordKey: 'det', wordform: 'det', nofabet: 'D EE1', pos: 'PN', feats: '' },
      { wordKey: 'fokuser', wordform: 'fokuser', nofabet: 'F OH0 K UH0 S EE1 R', pos: 'VB', feats: 'IMP' },
    ]);
    expect(Object.fromEntries(variants)).toEqual({
      fokuser: [
        { nofabet: 'F OO1 K UH0 S AX0 R', pos: 'NN', feats: 'PLU|IND', wordform: 'fokuser' },
        { nofabet: 'F OH0 K UH0 S EE1 R', pos: 'VB', feats: 'IMP', wordform: 'fokuser' },
      ],
      det: [{ nofabet: 'D EE1', pos: 'PN', wordform: 'det' }],
    });
  });

  it('keeps the form as the lexicon writes it: a name and an abbreviation stay told apart (plan 91, 1.8-146)', () => {
    const variants = variantsByWord([
      { wordKey: 'bi', wordform: 'BI', nofabet: 'B EE2 II3', pos: 'PM', feats: '' },
      { wordKey: 'bi', wordform: 'bi', nofabet: 'B II1', pos: 'VB', feats: '' },
    ]);
    expect(variants.get('bi')!.map((v) => v.wordform)).toEqual(['BI', 'bi']);
  });

  it('corrects each transcription by the word as written when the lexicon has a correction', () => {
    const rows = [
      { wordKey: 'tjue', wordform: 'tjue', nofabet: 'T J UU2 AX0', pos: 'NUM', feats: '' },
      { wordKey: 'tjern', wordform: 'tjern', nofabet: 'KJ AE1 RN', pos: 'NN', feats: '' },
    ];
    const corrected = variantsByWord(rows, LEXICON_OF_LANGUAGE['nb']!.correct);
    expect(corrected.get('tjue')![0].nofabet).toBe('KJ UU2 AX0');
    expect(corrected.get('tjern')![0].nofabet).toBe('KJ AE1 RN');
    expect(variantsByWord(rows).get('tjue')![0].nofabet).toBe('T J UU2 AX0');
  });

  it('reads Bokmål from NB Uttale østnorsk, tj corrected (plan 99, §7.1), and nothing else yet', () => {
    expect(LEXICON_OF_LANGUAGE['nb']).toMatchObject({ dialect: 'e', source: 'nb_uttale' });
    expect(LEXICON_OF_LANGUAGE['nb']!.correct).toBeInstanceOf(Function);
    expect(LEXICON_OF_LANGUAGE['nn']).toBeUndefined();
  });
});
