import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { occursIn } from '../../prisma/atom-links.js';

describe('occursIn — a word-list entry in an exercise (plan 91, 1.8-200)', () => {
  it('finds a word whole, in any case, and not inside another', () => {
    expect(occursIn('Ifølge kunden er siden treg.', 'ifølge')).toBe(true);
    expect(occursIn('hjerte', 'er')).toBe(false);
  });

  it.each([
    ['mener du at …?', '«Mener du at løsningen ikke virker på mobil?»'],
    ['da er vi enige om at …', 'Da er vi enige om at vi venter til fredag.'],
    ['hvis jeg har forstått … riktig', 'Hvis jeg har forstått deg riktig, starter vi på mandag.'],
    ['ha … på plass', 'Vi må ha overvåkning på plass.'],
    ['Så synd at ...!', 'Så synd at du er syk!'],
    ['fylle ... år', 'Hun skal fylle tretti år.'],
  ])('looks an entry with an open slot up by its fixed parts: %s', (entry, text) => {
    expect(occursIn(text, entry)).toBe(true);
  });

  it('keeps the parts of an entry in order and in one sentence', () => {
    expect(occursIn('På plass må vi ha utstyr.', 'ha … på plass')).toBe(false);
    expect(occursIn('Vi må ha tid. Alt er på plass.', 'ha … på plass')).toBe(false);
    expect(
      occursIn('Hvis jeg har forstått\n|\ndet er riktig', 'hvis jeg har forstått … riktig'),
    ).toBe(false);
  });

  it('does not ask for an optional part', () => {
    expect(occursIn('Kan du følge med på tallene?', 'følge med (på)')).toBe(true);
    expect(occursIn('Kan du følge med?', 'følge med (på)')).toBe(true);
    expect(occursIn('Vi må gjøre rent i dag.', 'gjøre rent (i ...)')).toBe(true);
  });

  it('lets a subject, an object or «ikke» stand after the first word of a verb only', () => {
    expect(occursIn('Fredag ruller teamet ut den nye versjonen.', 'ruller ut', true)).toBe(true);
    expect(occursIn('Du må følge den opp.', 'følge opp', true)).toBe(true);
    expect(occursIn('Fredag ruller teamet ut den nye versjonen.', 'ruller ut')).toBe(false);
    expect(occursIn('Følge med alle tre nye teamene opp.', 'følge opp', true)).toBe(false);
  });

  it('answers no for an entry with no fixed part', () => {
    expect(occursIn('Alt annet.', '…')).toBe(false);
  });
});

describe('norsk_it: word targets', () => {
  const read = <T>(file: string): T =>
    JSON.parse(readFileSync(join(__dirname, '../../prisma/data/norsk-it', file), 'utf-8')) as T;
  const vocab = read<Record<string, { words: { word: string }[] }>>('vocab.json');
  const exercises = read<
    Record<
      string,
      {
        key: string;
        content: { sentences?: { id: string; gaps: number[] }[] };
        wordTargets?: { word: string; item?: string }[];
      }[]
    >
  >('exercises.json');
  const targets = Object.values(exercises)
    .flat()
    .flatMap((ex) => (ex.wordTargets ?? []).map((target) => ({ ex, ...target })));

  it('name entries the word lists have and gaps the exercise has', () => {
    expect(targets.length).toBeGreaterThan(0);
    for (const { ex, word, item } of targets) {
      const colon = word.indexOf(':');
      expect(vocab[word.slice(0, colon)]?.words.map((w) => w.word)).toContain(
        word.slice(colon + 1),
      );
      const gaps = (ex.content.sentences ?? []).flatMap((s) =>
        s.gaps.map((gap) => `${s.id}#${gap}`),
      );
      expect(gaps).toContain(item);
    }
  });
});
