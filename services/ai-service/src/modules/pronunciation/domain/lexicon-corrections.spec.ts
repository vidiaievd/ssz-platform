import { correctNbTranscription } from './lexicon-corrections.js';
import { alignLetters } from './align-letters.js';

// Plan 99, §7.1 item 1: NB Uttale writes the tj of tjene / tjue as `T J`. Transcriptions are the
// lexicon's own rows (dev ai_db, 18.12).

describe('correctNbTranscription', () => {
  it.each([
    ['tjue', 'T J UU2 AX0', 'KJ UU2 AX0'],
    ['tjene', 'T J EE2 N AX0', 'KJ EE2 N AX0'],
    ['tjent', 'T J EE1 N T', 'KJ EE1 N T'],
    ['tjeneste', 'T J EE2 N AX0 S T AX0', 'KJ EE2 N AX0 S T AX0'],
    ['Tjeldsund', 'T J EH1 L S UH3 N', 'KJ EH1 L S UH3 N'],
    // The second pair is t + gj, not tj: the first is still read as one sound.
    ['tjenstgjøre', 'T J EH2 N S T J OE3 R AX0', 'KJ EH2 N S T J OE3 R AX0'],
  ])('reads a word-initial tj as KJ: %s', (word, nofabet, expected) => {
    expect(correctNbTranscription(word, nofabet)).toBe(expected);
  });

  it.each([
    ['betjene', 'B AX0 T J EE1 N AX0', 'B AX0 KJ EE1 N AX0'],
    ['opptjent', 'OAH1 P T J EE3 N T', 'OAH1 P KJ EE3 N T'],
    ['uttjent', 'UU1 T J EE3 N T', 'UU1 KJ EE3 N T'],
    ['selvbetjening', 'S EH2 L B AX0 T J EE3 N IH0 NG', 'S EH2 L B AX0 KJ EE3 N IH0 NG'],
    ['gudstjenstlig', 'G UH1 D S T J EE3 N S T L IH0', 'G UH1 D S KJ EE3 N S T L IH0'],
    ['opptjeningstid', 'OAH1 P T J AX0 N IH0 NG S T II3 D', 'OAH1 P KJ AX0 N IH0 NG S T II3 D'],
    ['politiførstebetjentens', 'P OH0 L IH0 T II1 F OEH0 RS RT AX0 B AX0 T J EH3 N T NX0 S', 'P OH0 L IH0 T II1 F OEH0 RS RT AX0 B AX0 KJ EH3 N T NX0 S'],
    ['barnevernstjenester', 'B AA2 RN AX0 V AE0 RN RS T J EE3 N AX0 S T AX0 R', 'B AA2 RN AX0 V AE0 RN RS KJ EE3 N AX0 S T AX0 R'],
  ])('reads the tj of a compound of tjene as KJ: %s', (word, nofabet, expected) => {
    expect(correctNbTranscription(word, nofabet)).toBe(expected);
  });

  it('keeps an r merged into the t as an r: fortjene', () => {
    expect(correctNbTranscription('fortjene', 'F OAH0 RT J EE1 N AX0')).toBe('F OAH0 R KJ EE1 N AX0');
    expect(correctNbTranscription('altertjeneste', 'AH2 L T AX0 R T J EE3 N AX0 S T AX0')).toBe(
      'AH2 L T AX0 R KJ EE3 N AX0 S T AX0',
    );
  });

  it.each([
    // t + jente
    ['stafettjentene', 'S T AH0 F EH1 T J EH3 N T NX0 AX0'],
    ['utbrettjentes', 'UU2 T B R AX0 T J EH3 N T AX0 S'],
    // gytje + n, vitje + nde
    ['gytjen', 'J YH2 T J AX0 N'],
    ['vitjende', 'V IH2 T J AX0 N AX0'],
    // t + juice, t + jeger, t + justering
    ['tomatjuicen', 'T OH0 M AA1 T J UU3 S NX0'],
    ['skattjeger', 'S K AH2 T J EE3 G AX0 R'],
    ['budsjettjustering', 'B UH0 S J EH1 T J UH0 S T EE1 R IH0 NG'],
    // s + tj is another sound (stjerne), not this fault
    ['vinterstjernene', 'V IH2 N T AX0 RS T J AE3 RN AX0 N AX0'],
    // a name with t + j
    ['antje', 'AH2 N T J AX0'],
    // already right
    ['tjern', 'KJ AE1 RN'],
    ['tjueen', 'KJ UH0 AX0 EE1 N'],
    ['tjo', 'T SJ OO1'],
  ])('leaves a real t + j and a right transcription as it came: %s', (word, nofabet) => {
    expect(correctNbTranscription(word, nofabet)).toBe(nofabet);
  });

  it('leaves a compound whose pairs cannot be told apart from its tj', () => {
    // two written tj, one pair: which one is it?
    expect(correctNbTranscription('tjenestetjue', 'KJ EE2 N AX0 S T AX0 T J UU3 AX0')).toBe('KJ EE2 N AX0 S T AX0 T J UU3 AX0');
  });

  it('lets the letters fall on the sounds: tj is one tied sound', () => {
    const tjue = alignLetters('tjue', correctNbTranscription('tjue', 'T J UU2 AX0'));
    expect(tjue?.[0]).toMatchObject({ s: 0, e: 2, kind: 'consonant', sounds: ['KJ'], tie: true });
    const betjene = alignLetters('betjene', correctNbTranscription('betjene', 'B AX0 T J EE1 N AX0'));
    expect(betjene?.find((seg) => seg.sounds.includes('KJ'))).toMatchObject({ s: 2, e: 4, tie: true });
  });
});
