import { describe, expect, it } from 'vitest';

import { spokenText } from './spoken-text.js';

describe('spokenText', () => {
  it.each([
    ['stilling', 'stilling'],
    ['passe på ...', 'passe på'],
    ['jeg er vant til å …', 'jeg er vant til å'],
    ['gjøre rent (i ...)', 'gjøre rent'],
    ['kjennskap (til)', 'kjennskap'],
    ['fylle ... år', 'fylle år'],
    ['hvis jeg har forstått … riktig', 'hvis jeg har forstått riktig'],
    ['Til lykke med ...!', 'Til lykke med!'],
    ['Alle som er bosatt i Norge, ...', 'Alle som er bosatt i Norge'],
    ['1. juledag', '1. juledag'],
    ['God jul!', 'God jul!'],
    ['en/ei bok', 'en bok'],
    ['han / hun', 'han'],
    ['stille seg (til (noe))', 'stille seg'],
  ])('%s → %s', (entry, said) => {
    expect(spokenText(entry)).toBe(said);
  });

  it.each(['', '...', '(noe)', '… ?'])('has nothing to say for «%s»', (entry) => {
    expect(spokenText(entry)).toBe('');
  });
});
