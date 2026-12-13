import { hearingForm, heardWord } from './word-hearing.js';

describe('second hearing of a toneme take (plan 91, OQ-151)', () => {
  it('finds the word among the words heard', () => {
    expect(heardWord(['nå', 'sier', 'jeg', 'jente', 'igjen'], 'jente', 'nb')).toBe(true);
    expect(heardWord(['nå', 'sier', 'jeg', 'tante', 'igjen'], 'jente', 'nb')).toBe(false);
  });

  it('forgives what NB-Whisper spells as the learner would: y as i, a doubled letter as one (1.8-147)', () => {
    expect(heardWord(['bi'], 'by', 'nb')).toBe(true);
    expect(heardWord(['takk'], 'tak', 'nb')).toBe(true);
    expect(heardWord(['vine'], 'vinne', 'nb')).toBe(true);
    expect(hearingForm('Sykkel', 'nb')).toBe('sikel');
  });

  it('still tells words apart by a sound that is there (OQ-151: fiske ↔ fisken is the one it lets through)', () => {
    expect(heardWord(['fisken'], 'fiske', 'nb')).toBe(false);
    expect(heardWord(['bønder'], 'bønner', 'nb')).toBe(false);
  });

  it('compares letter for letter in a language without look-alikes', () => {
    expect(heardWord(['bi'], 'by', 'xx')).toBe(false);
    expect(heardWord(['takk'], 'tak', 'xx')).toBe(true);
  });

  it('hears nothing in an empty word', () => {
    expect(heardWord([''], '', 'nb')).toBe(false);
  });
});
