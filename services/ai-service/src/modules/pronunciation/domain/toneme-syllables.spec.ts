import { syllableArrows, syllableLabels } from './toneme-syllables.js';

// The step 6b.2 calibration curves (toneme-feature.spec.ts): Azure TTS in the carrier, 10 ms frames
// from the stressed vowel's start.
const BONNER_PERNILLE = {
  vowelMs: 70,
  points: [
    2, 1.7, 1.5, 1.2, 0.8, 0.3, 0.1, 0.1, -0.3, -0.8, -1.4, -1.8, -2.1, -2.3, -2.5, -2.3, -2.2, -2.3, -2.3, -2.3, -2.3,
    -2.4,
  ],
};
const BONDER_ISELIN = {
  vowelMs: 90,
  points: [
    -0.3, -0.7, -1.1, -1.5, -1.8, -2.2, -2.5, -2.5, -2.7, -2.9, -2.9, -3, -3.1, -3.1, -3.1, -3.2, -3.1, -2.9, -2.7,
    -2.4, -2.2, -2, -1.7, -1.4, -1.4,
  ],
};

describe('syllableArrows (plan 91, П-25)', () => {
  it('reads toneme 2 of «bønner» as a fall that goes on past the stressed vowel', () => {
    expect(syllableArrows(BONNER_PERNILLE.points, 10, BONNER_PERNILLE.vowelMs)).toEqual(['down', 'down']);
  });

  it('reads toneme 1 of «bønder» as a fall, then a rise on the next syllable', () => {
    expect(syllableArrows(BONDER_ISELIN.points, 10, BONDER_ISELIN.vowelMs)).toEqual(['down', 'up']);
  });

  it('does not break on a voiceless consonant between the syllables', () => {
    // *jente*: e, n voiced; t unvoiced; e voiced.
    const points = [0, 0.4, 0.8, 1.2, 1.6, 2, 2.2, null, null, null, 2.5, 3, 3.5, 4];
    expect(syllableArrows(points, 10, 60)).toEqual(['up', 'up']);
  });

  it('draws a change under a semitone level', () => {
    expect(syllableArrows([0, 0.2, 0.4, 0.5, 0.5, 0.3, 0.1, 0], 10, 40)).toEqual(['level', 'level']);
  });

  it('turns no arrow on one wild frame', () => {
    expect(syllableArrows([0, 0, 9, 0, 0, 0, 0, 0, 0, -0.2, 0, 0], 10, 60)).toEqual(['level', 'level']);
  });

  it('draws nothing when a syllable has too little voice', () => {
    expect(syllableArrows([0, 1, 2, 3, null, null, 4], 10, 40)).toBeNull();
    expect(syllableArrows([null, null, 1, null, 0, 1, 2], 10, 40)).toBeNull();
  });
});

describe('syllableLabels (plan 91, П-25)', () => {
  it.each([
    ['jente', ['jen', 'te']],
    ['gutten', ['gut', 'ten']],
    ['kaker', ['ka', 'ker']],
    ['bønner', ['bøn', 'ner']],
    ['lampe', ['lam', 'pe']],
    ['alle', ['al', 'le']],
    ['meieri', null],
  ] as const)('splits «%s» at its stressed syllable', (word, labels) => {
    expect(syllableLabels(word, 0, 2)).toEqual(labels);
  });

  it('keeps a diphthong one syllable and an onset cluster together', () => {
    expect(syllableLabels('feiret', 0, 2)).toEqual(['fei', 'ret']);
    expect(syllableLabels('bikkje', 0, 2)).toEqual(['bik', 'kje']);
  });

  it('starts from the stressed syllable when it is not the first', () => {
    expect(syllableLabels('betale', 1, 3)).toEqual(['ta', 'le']);
  });

  it('keeps the word as written', () => {
    expect(syllableLabels('Jente', 0, 2)).toEqual(['Jen', 'te']);
  });

  it('gives no label when nothing follows the stressed syllable or the counts differ', () => {
    expect(syllableLabels('jente', 1, 2)).toBeNull();
    expect(syllableLabels('jente', 0, 3)).toBeNull();
  });
});
