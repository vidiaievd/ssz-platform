import type { SpeakingSnapshot } from '@ssz/shared-kernel/read-aloud';
import {
  ruleOnSpeech,
  type ProposedSpeechPrompt,
  type ProposedSpeechReview,
} from '../../../src/modules/ai-drafts/domain/speech-verdict.js';
import type { AttemptSpeechTask } from '../../../src/modules/attempts/domain/speech-task.js';

// Plan 104, К1 — what the engine makes of a model's review of a live answer (§7).

const levels = ['', '', '', ''] as [string, string, string, string];
/** Of the words: content ×2, politeness ×1 — 9 points a prompt. By ear: pron, flow. */
const RUBRIC: SpeakingSnapshot = {
  criteria: [
    { id: 'pron', name: 'Uttale', desc: '', weight: 2, levels, studentVisible: true },
    { id: 'flow', name: 'Flyt', desc: '', weight: 1, levels, studentVisible: true },
    { id: 'content', name: 'Innhold', desc: '', weight: 2, levels, studentVisible: true },
    { id: 'x1', name: 'Høflighet', desc: '', weight: 1, levels, studentVisible: false },
  ],
  passScore: 14,
  mode: 'dialogue',
};

const crit = { yes: 'gjør det', partly: 'nesten' };
const TASKS: AttemptSpeechTask[] = [
  { itemKey: 'p1', taskKey: 'be.raad', criteria: crit },
  { itemKey: 'p2', taskKey: 'be.raad', criteria: crit },
  { itemKey: 'p2', taskKey: 'samtale.avslutte', criteria: null },
  { itemKey: null, taskKey: 'fortell.oppsummere', criteria: crit },
];

const reviewed = (itemId: string, content: number, polite: number): ProposedSpeechPrompt => ({
  itemId,
  status: 'reviewed',
  words: [{ text: 'hei', agreed: true, other: null }],
  marks: [
    { criterionId: 'content', mark: content, reason: 'r' },
    { criterionId: 'x1', mark: polite, reason: 'r' },
  ],
});
const unclear = (itemId: string): ProposedSpeechPrompt => ({
  itemId,
  status: 'unclear',
  words: [{ text: 'mm', agreed: false, other: 'men' }],
  marks: [],
});
const remark = (itemId: string, aspect = 'grammar') => ({
  itemId,
  sentenceIndex: 1,
  aspect,
  fragment: 'jeg har',
  comment: 'k',
  suggestion: null,
});
const mark = (itemKey: string | null, taskKey: string, result: 'yes' | 'partly' | 'no' = 'yes') => ({
  itemKey,
  taskKey,
  result,
  reason: 'fordi',
});

const rule = (ids: string[], over: Partial<ProposedSpeechReview>, rubric: SpeakingSnapshot | null = RUBRIC) =>
  ruleOnSpeech(ids, rubric, TASKS, { outcome: 'approved', prompts: [], items: [], speechMarks: [], ...over } as ProposedSpeechReview);

describe('ruleOnSpeech', () => {
  it('adds the marks up prompt by prompt and suggests by their share, not by the rubric’s pass mark', () => {
    const { value } = rule(['p1', 'p2'], { prompts: [reviewed('p1', 3, 3), reviewed('p2', 2, 2)] });
    expect(value).toMatchObject({ outcome: 'approved', score: 83, suggestedRating: 'GOOD' });
    expect(value.speech).toMatchObject({ points: 15, max: 18 });
    expect(value.speech?.prompts.map((p) => [p.points, p.max])).toEqual([[9, 9], [6, 9]]);
    expect(value.speech?.criteria.map((c) => [c.id, c.marked])).toEqual([
      ['pron', false],
      ['flow', false],
      ['content', true],
      ['x1', true],
    ]);
  });

  it('suggests HARD under 80 %, AGAIN for work off the task whatever the marks', () => {
    const prompts = [reviewed('p1', 2, 2), reviewed('p2', 2, 2)];
    expect(rule(['p1', 'p2'], { prompts }).value).toMatchObject({ score: 67, suggestedRating: 'HARD' });
    const off = [reviewed('p1', 3, 3), reviewed('p2', 3, 3)];
    expect(rule(['p1', 'p2'], { prompts: off, outcome: 'returned' }).value.suggestedRating).toBe('AGAIN');
  });

  it('leaves a prompt nobody made out without marks, remarks or a task mark — and out of the points', () => {
    const { value } = rule(['p1', 'p2'], {
      prompts: [reviewed('p1', 3, 3), { ...unclear('p2'), marks: reviewed('p2', 0, 0).marks }],
      items: [remark('p1'), remark('p2')],
      speechMarks: [mark('p1', 'be.raad'), mark('p2', 'be.raad', 'no'), mark(null, 'fortell.oppsummere')],
    });
    expect(value).toMatchObject({ score: 100, suggestedRating: 'GOOD' });
    expect(value.speech).toMatchObject({ points: 9, max: 9 });
    expect(value.speech?.prompts[1]).toEqual({ ...unclear('p2'), points: null, max: null });
    expect(value.items.map((i) => i.itemId)).toEqual(['p1']);
    // The whole work's task waits for the whole work.
    expect(value.speechMarks).toEqual([mark('p1', 'be.raad')]);
  });

  it('has no opinion on the whole when under half was made out, and keeps what it has on the part', () => {
    const { value } = rule(['p1', 'p2', 'p3'], { prompts: [reviewed('p1', 3, 3), unclear('p2'), unclear('p3')] });
    expect(value).toMatchObject({ outcome: null, score: null, suggestedRating: null });
    expect(value.speech).toMatchObject({ points: 9, max: 9 });
  });

  it('takes work where nothing was made out without a verdict', () => {
    const { value } = rule(['p1', 'p2'], { outcome: null, prompts: [unclear('p1'), unclear('p2')] });
    expect(value).toMatchObject({ outcome: null, score: null, suggestedRating: null, items: [], speechMarks: [] });
    expect(value.speech).toMatchObject({ points: 0, max: 0 });
  });

  it('drops a mark and a remark on how it sounded: the model read a transcript', () => {
    const p1 = reviewed('p1', 3, 3);
    p1.marks.push({ criterionId: 'pron', mark: 0, reason: 'r' }, { criterionId: 'flow', mark: 0, reason: 'r' });
    const { value } = rule(['p1'], { prompts: [p1], items: [remark('p1', 'pronunciation'), remark('p1')] });
    expect(value.score).toBe(100);
    expect(value.speech?.prompts[0]?.marks.map((m) => m.criterionId)).toEqual(['content', 'x1']);
    expect(value.items.map((i) => i.aspect)).toEqual(['grammar']);
  });

  it('marks only the attempt’s own tasks with criteria, and never moves the points by them', () => {
    const prompts = [reviewed('p1', 3, 3), reviewed('p2', 3, 3)];
    const speechMarks = [
      mark(null, 'fortell.oppsummere', 'partly'),
      mark('p2', 'samtale.avslutte'), // no criteria (Р13)
      mark('p1', 'be.hjelp'), // not in the attempt
      mark('p1', 'be.raad', 'no'),
    ];
    const { value } = rule(['p1', 'p2'], { prompts, speechMarks });
    expect(value.speechMarks).toEqual([mark('p1', 'be.raad', 'no'), mark(null, 'fortell.oppsummere', 'partly')]);
    expect(value).toMatchObject({ score: 100, suggestedRating: 'GOOD' });
  });

  it('says what is missing: a prompt, a mark, the verdict', () => {
    expect(rule(['p1', 'p2'], { prompts: [reviewed('p1', 3, 3)] }).error).toEqual(['p2']);
    const half = reviewed('p1', 3, 3);
    half.marks.pop();
    expect(rule(['p1'], { prompts: [half] }).error).toEqual(['p1:x1']);
    expect(rule(['p1'], { prompts: [reviewed('p1', 3, 3)], outcome: null }).error).toEqual(['outcome']);
  });

  it('carries remarks and no opinion when the rubric is by ear alone', () => {
    const byEar = { ...RUBRIC, criteria: RUBRIC.criteria.slice(0, 2) };
    const { value } = rule(['p1'], { prompts: [{ ...reviewed('p1', 3, 3), marks: [] }], items: [remark('p1')] }, byEar);
    expect(value).toMatchObject({ outcome: 'approved', score: null, suggestedRating: null });
    expect(value.items).toHaveLength(1);
  });
});
