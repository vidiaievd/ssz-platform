import {
  orderByInstructionLanguage,
  pickByInstructionLanguage,
} from './instruction-language-order.js';

const id = (language: string) => language;

describe('instruction language order (plan 100, Р4)', () => {
  it('ranks asked, then the exercise language, then English, then the rest in arrival order', () => {
    expect(orderByInstructionLanguage(['nb', 'en', 'uk', 'ru'], id, 'uk', 'ru')).toEqual([
      'uk',
      'ru',
      'en',
      'nb',
    ]);
    expect(orderByInstructionLanguage(['nb', 'en', 'ru'], id, 'uk', 'ru')).toEqual([
      'ru',
      'en',
      'nb',
    ]);
  });

  it('starts from the exercise language when nothing is asked', () => {
    expect(pickByInstructionLanguage(['en', 'nb'], id, undefined, 'nb')).toBe('nb');
  });

  it('answers null for an exercise without instructions', () => {
    expect(pickByInstructionLanguage([], id, 'uk', 'ru')).toBeNull();
  });
});
