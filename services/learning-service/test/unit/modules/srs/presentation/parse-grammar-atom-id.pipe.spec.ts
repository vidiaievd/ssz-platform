import { ParseGrammarAtomIdPipe } from '../../../../../src/modules/srs/presentation/pipes/parse-grammar-atom-id.pipe.js';

describe('ParseGrammarAtomIdPipe (plan 101)', () => {
  const pipe = new ParseGrammarAtomIdPipe();

  it('takes a course atom uuid and a catalogue key', () => {
    // uuidv5, as the seeded atoms are.
    expect(pipe.transform('2ed6657d-e927-568b-95e1-2665a8aea6a2')).toBe('2ed6657d-e927-568b-95e1-2665a8aea6a2');
    expect(pipe.transform('nb:passive.s-form')).toBe('nb:passive.s-form');
  });

  it('refuses a sound and anything else', () => {
    expect(() => pipe.transform('nb:kj')).toThrow('atomId must be');
    expect(() => pipe.transform('passive')).toThrow('atomId must be');
  });
});
