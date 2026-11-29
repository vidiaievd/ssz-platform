import { jest } from '@jest/globals';
import type { LexiconVariant } from '../domain/align-word.js';
import type { PosToken } from '../domain/narrow-variants.js';
import { PassageVariants } from './passage-variants.js';
import { PassageWords } from './passage-words.js';
import type { IPronunciationLexiconReader } from './ports/pronunciation-lexicon.reader.js';

// Plan 95, step 4 (Q2): the trainer leaves function words out, told as the review tells them.

const LEXICON = new Map<string, LexiconVariant[]>([
  ['takk', [{ nofabet: 'T AH1 K', pos: 'NN' }]],
  ['for', [{ nofabet: 'F OH1 R', pos: 'PP' }]],
  ['maten', [{ nofabet: 'M AA1 T AX0 N', pos: 'NN' }]],
]);
const TOKENS: PosToken[] = [
  { text: 'Takk', start: 0, end: 4, upos: 'NOUN', morph: '', sentStart: true },
  { text: 'for', start: 5, end: 8, upos: 'ADP', morph: '', sentStart: false },
  { text: 'maten', start: 9, end: 14, upos: 'NOUN', morph: '', sentStart: false },
  { text: '!', start: 14, end: 15, upos: 'PUNCT', morph: '', sentStart: false },
];

function make(tag: () => Promise<PosToken[]>, lexiconFails = false) {
  const variantsOf = jest.fn<IPronunciationLexiconReader['variantsOf']>(async () => {
    if (lexiconFails) throw new Error('db down');
    return LEXICON;
  });
  return new PassageWords(new PassageVariants({ variantsOf }, { tag: jest.fn(tag) }));
}

describe('PassageWords', () => {
  it('marks the function words of the passage by their tag', async () => {
    expect(await make(async () => TOKENS).of('nb', 'Takk for maten!')).toEqual([
      { text: 'takk', functionWord: false },
      { text: 'for', functionWord: true },
      { text: 'maten', functionWord: false },
    ]);
  });

  it('falls back on the lexicon when the tagger is down', async () => {
    const words = await make(async () => {
      throw new Error('tagger_not_loaded');
    }).of('nb', 'Takk for maten!');
    expect(words.map((w) => w.functionWord)).toEqual([false, true, false]);
  });

  it('throws when the lexicon is unreadable', async () => {
    await expect(make(async () => TOKENS, true).of('nb', 'Takk for maten!')).rejects.toThrow('db down');
  });
});
