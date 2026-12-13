import { LEANING_AT } from './toneme-comparison.js';
import { stressedChange, syllableArrows, syllableLabels } from './toneme-syllables.js';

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

describe('stressedChange (plan 91, П-25, 1.8-120)', () => {
  it('reads the fall inside the stressed vowel of «bønner» and of «bønder» alike', () => {
    expect(stressedChange(BONNER_PERNILLE.points, 10, BONNER_PERNILLE.vowelMs)).toBeLessThan(-1);
    expect(stressedChange(BONDER_ISELIN.points, 10, BONDER_ISELIN.vowelMs)).toBeLessThan(-1);
  });

  it('turns on no wild frame', () => {
    expect(stressedChange([0, 0, 9, 0, 0, 0, 0], 10, 60)).toBe(0);
  });

  it('is null when the stressed vowel has too little voice', () => {
    expect(stressedChange([0, 1, null, null, 4], 10, 40)).toBeNull();
    expect(stressedChange([null, null, 1, null, 0, 1, 2], 10, 40)).toBeNull();
  });
});

describe('syllableArrows (plan 91, П-25, 1.8-120)', () => {
  // Scores as the 86 `nb` references keep them: toneme 1 ≈ 0.5, toneme 2 ≈ 4.3.
  const TONE_1 = { stressedChange: -1.8, score: 0.5 };
  const TONE_2 = { stressedChange: -2.4, score: 4.3 };

  it('tells the tonemes apart by the step to the next syllable', () => {
    expect(syllableArrows(TONE_1, TONE_1).reference).toEqual(['down', 'level']);
    expect(syllableArrows(TONE_2, TONE_2).reference).toEqual(['down', 'down']);
  });

  it('draws a rise when the next syllable is a semitone above the onset', () => {
    expect(syllableArrows({ stressedChange: 0.2, score: -1.6 }, TONE_1).reference).toEqual(['level', 'up']);
  });

  it('turns the step down on the verdict’s own line', () => {
    expect(syllableArrows({ stressedChange: -2, score: LEANING_AT + 0.01 }, TONE_2).reference[1]).toBe('down');
    expect(syllableArrows({ stressedChange: -2, score: LEANING_AT }, TONE_2).reference[1]).toBe('level');
  });

  it('gives the learner the reference’s arrows for the same melody cut a few frames apart', () => {
    // The reference sits just past a threshold, the learner just short of it.
    const reference = { stressedChange: -1.1, score: 2.2 };
    const learner = { stressedChange: -0.8, score: 1.6 };
    expect(syllableArrows(reference, learner)).toEqual({ reference: ['down', 'down'], learner: ['down', 'down'] });
  });

  it('shows the learner’s own arrows when the melody is another', () => {
    expect(syllableArrows(TONE_2, { stressedChange: 0.6, score: -3 })).toEqual({
      reference: ['down', 'down'],
      learner: ['level', 'up'],
    });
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
