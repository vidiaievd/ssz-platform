import type { HeardWord } from '../../../providers/domain/speech-result.js';
import { compareHearings, MADE_OUT_SHARE } from './compare-hearings.js';
import { heardWords, TWO_HEARINGS } from './two-hearings.fixture.js';

// Plan 104, К2.

/** Words half a second apart, from `fromMs`. */
const said = (text: string, fromMs = 0): HeardWord[] =>
  text.split(' ').filter(Boolean).map((t, i) => ({ text: t, startMs: fromMs + i * 500, endMs: fromMs + i * 500 + 400, confidence: null }));

describe('compareHearings', () => {
  it('agrees on every word both heard', () => {
    const c = compareHearings(said('jeg bor i oslo'), said('jeg bor i oslo'));
    expect(c.words).toEqual(['jeg', 'bor', 'i', 'oslo'].map((text) => ({ text, agreed: true, other: null })));
    expect(c).toMatchObject({ marked: 'jeg bor i oslo', share: 1 });
  });

  it('contests a word heard differently, the second hearing standing', () => {
    const c = compareHearings(said('jeg har jobbe her'), said('jeg har jobbet her'));
    expect(c.words[2]).toEqual({ text: 'jobbet', agreed: false, other: 'jobbe' });
    expect(c).toMatchObject({ marked: 'jeg har {jobbe | jobbet} her', share: 0.75 });
  });

  it('keeps a word only one of them heard, whichever it was', () => {
    const first = compareHearings(said('vi har ja løst det'), [...said('vi har'), ...said('løst det', 1_500)]);
    expect(first.words[2]).toEqual({ text: 'ja', agreed: false, other: null });
    expect(first.marked).toBe('vi har {ja | } løst det');
    const second = compareHearings([...said('vi har'), ...said('løst det', 1_500)], said('vi har ja løst det'));
    expect(second.words[2]).toEqual({ text: 'ja', agreed: false, other: null });
    expect(second.marked).toBe('vi har { | ja} løst det');
  });

  it('pairs a stretch of several words by the moment they were said', () => {
    const c = compareHearings(said('nei vær ikke konkret takk'), [
      ...said('nei'),
      { text: 'være', startMs: 500, endMs: 1_300, confidence: null },
      { text: 'korrekt', startMs: 1_500, endMs: 1_900, confidence: null },
      ...said('takk', 2_000),
    ]);
    expect(c.words.slice(1, 3)).toEqual([
      { text: 'være', agreed: false, other: 'vær ikke' },
      { text: 'korrekt', agreed: false, other: 'konkret' },
    ]);
  });

  it('takes a compound written apart for the same word, in the joined form', () => {
    const apart = compareHearings(said('bruk kule punkter'), [...said('bruk'), { text: 'kulepunkter', startMs: 500, endMs: 1_400, confidence: null }]);
    expect(apart).toMatchObject({ marked: 'bruk kulepunkter', share: 1 });
    const other = compareHearings([{ text: 'e-post', startMs: 0, endMs: 900, confidence: null }], said('e post'));
    expect(other).toMatchObject({ marked: 'e-post', share: 1 });
  });

  it('does not take the same word said seconds apart for one word', () => {
    const c = compareHearings(said('og'), said('og', 3_000));
    expect(c.words.every((w) => !w.agreed)).toBe(true);
    expect(c.share).toBe(0);
  });

  it('matches a repeated word with the one beside it', () => {
    // The first hearing missed the first «og»: its «og» is the second one.
    const c = compareHearings([{ text: 'og', startMs: 400, endMs: 600, confidence: null }], [
      { text: 'og', startMs: 0, endMs: 200, confidence: null },
      { text: 'og', startMs: 400, endMs: 600, confidence: null },
    ]);
    expect(c.words.map((w) => w.agreed)).toEqual([false, true]);
  });

  it('shares nothing when either heard nothing', () => {
    expect(compareHearings([], [])).toEqual({ words: [], marked: '', share: 0 });
    expect(compareHearings(said('ja'), [])).toEqual({ words: [{ text: 'ja', agreed: false, other: null }], marked: '{ja | }', share: 0 });
  });

  it('compares three minutes of speech at once', () => {
    const long = said(Array.from({ length: 500 }, (_, i) => `ord${i % 40}`).join(' '));
    expect(compareHearings(long, long).share).toBe(1);
  });
});

describe('compareHearings on the measured takes (plan 104, §1.3)', () => {
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const compared = TWO_HEARINGS.map((take) => ({ take, c: compareHearings(heardWords(take.first), heardWords(take.second)) }));

  it('agrees on words that are right nine times out of ten', () => {
    let agreed = 0;
    let right = 0;
    for (const { take, c } of compared) {
      const passage = new Set(take.passage.split(/[\s–—/]+/).flatMap((w) => [plain(w), ...w.split('-').map(plain)]));
      for (const word of c.words.filter((w) => w.agreed)) {
        agreed += 1;
        if (passage.has(plain(word.text))) right += 1;
      }
    }
    expect(agreed).toBeGreaterThan(250);
    expect(right / agreed).toBeGreaterThan(0.88);
  });

  it('never agrees on the endings Whisper lost in a correctly read word', () => {
    // *utviklet … jobbet … fokuser … forespørsler … skriv* — none of the forms below is in this passage.
    const advice = compared.filter(({ take }) => take.passage.startsWith('Nei, fokuser'));
    expect(advice.length).toBeGreaterThan(0);
    const agreed = advice.flatMap(({ c }) => c.words.filter((w) => w.agreed).map((w) => w.text));
    for (const misheard of ['jobbe', 'fokusere', 'forespørsel', 'utvikler', 'skrift']) expect(agreed).not.toContain(misheard);
  });

  it('calls eight of the 27 takes not made out: no speech, or a few words nobody could follow', () => {
    expect(compared.filter(({ c }) => c.share < MADE_OUT_SHARE)).toHaveLength(8);
  });
});
