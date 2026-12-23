import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Exercise {
  key: string;
  template: string;
  content: Record<string, any>;
  expectedAnswers: Record<string, any>;
}

const read = (course: string): Record<string, Exercise[]> =>
  JSON.parse(
    readFileSync(join(__dirname, `../../prisma/data/${course}/exercises.json`), 'utf-8'),
  ) as Record<string, Exercise[]>;

const b1 = read('norsk-b1');
const a2 = read('ny-i-norge-a2');
const find = (course: Record<string, Exercise[]>, key: string): Exercise =>
  Object.values(course)
    .flat()
    .find((exercise) => exercise.key === key)!;

describe('course exercises whose key used to refuse a right answer (plan 91, 1.8-196)', () => {
  it('gives the direct speech beside every at / om / question-word gap', () => {
    // «Kari spurte … han ville bytte jobb» alone takes «om» as well as «hvorfor».
    const { sentences } = find(b1, 'b1-g1-wbf-01').content;
    expect(sentences.filter((sentence: { hint?: string }) => !sentence.hint)).toEqual([]);
  });

  it('accepts regret with and without «ha»', () => {
    for (const n of [1, 2, 3, 4]) {
      const accepted: string[] = find(b1, `b1-gr4-anger${n}`).expectedAnswers.accepted_answers;
      const withHa = accepted.filter((answer) => answer.includes(' ha '));
      expect(withHa).toHaveLength(2);
      for (const answer of withHa) expect(accepted).toContain(answer.replace(' ha ', ' '));
    }
  });

  it('leaves the learner something to choose, and something to choose by', () => {
    const ikke = find(a2, 'g17-fib-ikke');
    expect(ikke.content.word_bank).toEqual(['er ikke', 'ikke er']);
    expect(ikke.expectedAnswers.blanks[0].accepted_answers).toEqual(['ikke er']);

    const connectors = b1['10'].filter((exercise) => exercise.template === 'fill_in_blank');
    for (const { content } of connectors) {
      expect(content.text_with_blanks).not.toMatch(/^___1___/);
    }
  });
});
