import * as wt from '@ssz/shared-kernel/writing-task';
import * as ec from '@ssz/shared-kernel/error-correction';
import * as tr from '@ssz/shared-kernel/translate';
import * as ra from '@ssz/shared-kernel/read-aloud';
import * as sa from '@ssz/shared-kernel/short-answer';
import {
  keyMayBeOwed,
  learnerKeyOf,
  MAX_ALTERNATIVES,
} from '../../../../src/modules/attempts/application/services/learner-key.js';
import type { AttemptStatus } from '../../../../src/modules/attempts/domain/entities/attempt.entity.js';

const ENVELOPE = { id: 'ex-1', moduleId: 'm-1', title: 'T', updatedAt: '2026-11-29T00:00:00Z' };

// ── Fixtures, built through the kernels' own writers so the columns are the real shape ──

function writingTask(settings: Partial<wt.Settings> = {}, model = 'Hei Kari! Takk for sist.') {
  const ex: wt.WritingTask = {
    ...ENVELOPE,
    type: 'writing_task',
    ...wt.emptyContent(),
    model,
    points: [
      { id: 'p1', text: 'Takk for invitasjonen', keywords: ['takk'], required: true },
      { id: 'p2', text: '', keywords: [], required: false },
    ],
  };
  ex.settings = { ...ex.settings, ...settings };
  return { content: wt.toContent(ex), expectedAnswers: wt.toExpectedAnswers(ex) };
}

function errorCorrection(showRefs: ec.ShowRefsPolicy = 'afterGraded') {
  const ex: ec.ErrorCorrection = {
    ...ENVELOPE,
    type: 'error_correction',
    instructions: 'Rett feilene',
    mode: 'sentences',
    note: '',
    items: [
      {
        id: 'i1',
        wrong: 'Jeg har bodd her i to år siden.',
        ref: 'Jeg har bodd her i to år.',
        alts: ['Jeg har (bodd|levd) her i to år.'],
        meta: {},
        teacherNote: 'Watch the tense',
      },
      { id: 'i2', wrong: '', ref: '', alts: [], meta: {} },
    ],
    hints: { ...ec.DEFAULT_HINTS },
    check: { ...ec.DEFAULT_CHECK },
    flow: { ...ec.DEFAULT_FLOW, showRefs },
    ai: { ...ec.DEFAULT_AI },
  };
  return { content: ec.toContent(ex), expectedAnswers: ec.toExpectedAnswers(ex) };
}

function translate(showRefs: tr.ShowRefsPolicy = 'afterGraded', refs = ['Jeg (bor|lever) i Oslo.']) {
  const ex: tr.Translate = {
    ...ENVELOPE,
    type: 'translate_to_target',
    instructions: 'Oversett',
    dir: 'to_target',
    langs: { explain: 'Russisk', target: 'Norsk' },
    format: 'set',
    note: '',
    items: [
      {
        id: 't1',
        dir: 'to_target',
        source: 'Я живу в Осло.',
        refs,
        gloss: [],
        require: [],
        forbid: [],
        explanation: 'bo — about where you live',
        teacherNote: 'teacher only',
      },
    ],
    check: { ...tr.DEFAULT_CHECK },
    flow: { ...tr.DEFAULT_FLOW, showRefs },
    ai: { ...tr.DEFAULT_AI },
  };
  return { content: tr.toContent(ex), expectedAnswers: tr.toExpectedAnswers(ex) };
}

function readAloud(mode: ra.Mode, settings: Partial<ra.Settings> = {}, model = '') {
  const ex = ra.emptyContent('nb');
  ex.mode = mode;
  const prompt = ra.newPrompt(mode);
  prompt.id = 'r1';
  prompt.label = 'Del 1';
  prompt.text = mode === 'read' ? 'Jeg heter Kari og bor i Bergen.' : '';
  prompt.note = 'Modellsvar: … Lytt etter tonem.';
  prompt.model = model;
  ex.prompts = [prompt];
  ex.settings = { ...ex.settings, ...settings };
  ex.rubric = ex.rubric.map((c, i) => ({ ...c, studentVisible: i !== 0 }));
  return { content: ra.toContent(ex), expectedAnswers: ra.toExpectedAnswers(ex) };
}

function shortAnswer(showModel: sa.ShowModelPolicy = 'onClose') {
  const doc = sa.emptyContent();
  doc.questions = [
    {
      id: 'q1',
      kind: 'reading',
      passage: 'Kari bor i Bergen.',
      prompt: 'Hvor bor Kari?',
      model: 'Hun bor i Bergen.',
      elements: [{ id: 'e1', label: 'Bergen', anchors: ['bergen'], required: true }],
      why: 'Teksten sier det i første setning.',
    },
  ];
  doc.settings = { ...doc.settings, showModel };
  return { content: sa.toContent(doc), expectedAnswers: sa.toExpectedAnswers(doc) };
}

const key = (templateCode: string, status: AttemptStatus, doc: { content: unknown; expectedAnswers: unknown }) =>
  learnerKeyOf({ templateCode, status, ...doc });

describe('learnerKeyOf — when the key opens (plan 91, 1a.3a)', () => {
  it.each<AttemptStatus>(['IN_PROGRESS', 'SUBMITTED', 'RETURNED', 'ABANDONED'])(
    'gives nothing on %s, whatever the policy',
    (status) => {
      expect(key('writing_task', status, writingTask())).toBeNull();
      expect(key('translate_to_target', status, translate('afterSubmit'))).toBeNull();
      expect(key('short_answer', status, shortAnswer('always'))).toBeNull();
      expect(keyMayBeOwed('writing_task', status)).toBe(false);
    },
  );

  it('opens afterGraded on a verdict and on NO_REVIEWER, not while a reviewer is awaited', () => {
    expect(key('writing_task', 'SCORED', writingTask())).not.toBeNull();
    expect(key('writing_task', 'NO_REVIEWER', writingTask())).not.toBeNull();
    expect(key('writing_task', 'ROUTED_FOR_REVIEW', writingTask())).toBeNull();
    expect(key('error_correction', 'ROUTED_FOR_REVIEW', errorCorrection('afterGraded'))).toBeNull();
    expect(key('read_aloud', 'ROUTED_FOR_REVIEW', readAloud('read'))).toBeNull();
  });

  it('opens afterSubmit / onClose as soon as the work is handed in', () => {
    expect(key('error_correction', 'ROUTED_FOR_REVIEW', errorCorrection('afterSubmit'))).not.toBeNull();
    expect(key('translate_to_target', 'ROUTED_FOR_REVIEW', translate('afterSubmit'))).not.toBeNull();
    expect(key('short_answer', 'ROUTED_FOR_REVIEW', shortAnswer('onClose'))).not.toBeNull();
  });

  it('never opens under never', () => {
    expect(key('writing_task', 'SCORED', writingTask({ showModel: 'never', showRubric: 'never' }))).toBeNull();
    expect(key('error_correction', 'SCORED', errorCorrection('never'))).toBeNull();
    expect(key('translate_to_target', 'NO_REVIEWER', translate('never'))).toBeNull();
    expect(key('short_answer', 'NO_REVIEWER', shortAnswer('never'))).toBeNull();
    expect(key('read_aloud', 'NO_REVIEWER', readAloud('read', { showModel: 'never', showRubric: 'never' }))).toBeNull();
  });

  it('has no key for templates the machine settles', () => {
    expect(keyMayBeOwed('multiple_choice', 'SCORED')).toBe(false);
    expect(key('multiple_choice', 'SCORED', { content: {}, expectedAnswers: {} })).toBeNull();
  });
});

describe('learnerKeyOf — what travels', () => {
  it('writing_task: the model, the written points and the rubric with its levels', () => {
    const k = key('writing_task', 'NO_REVIEWER', writingTask());
    expect(k).toMatchObject({
      templateCode: 'writing_task',
      model: 'Hei Kari! Takk for sist.',
      points: [{ id: 'p1', text: 'Takk for invitasjonen', required: true }],
    });
    if (k?.templateCode !== 'writing_task') throw new Error('shape');
    expect(k.rubric?.length).toBeGreaterThan(0);
    expect(k.rubric?.[0]?.levels).toHaveLength(4);
    // The pre-check's keywords are the AI's, not the learner's.
    expect(JSON.stringify(k)).not.toContain('keywords');
  });

  it('writing_task: the rubric alone under showModel never; no model when none was written', () => {
    const noModel = key('writing_task', 'SCORED', writingTask({ showModel: 'never' }));
    expect(noModel).toMatchObject({ model: null });
    expect(key('writing_task', 'SCORED', writingTask({}, '   '))).toMatchObject({ model: null });
    expect(key('writing_task', 'SCORED', writingTask({ showRubric: 'never' }))).toMatchObject({ rubric: null });
  });

  it('error_correction: the correction, other accepted ones, the fixes — not the teacher note', () => {
    const k = key('error_correction', 'SCORED', errorCorrection());
    expect(k).toMatchObject({
      templateCode: 'error_correction',
      items: [
        {
          id: 'i1',
          wrong: 'Jeg har bodd her i to år siden.',
          corrected: 'Jeg har bodd her i to år.',
          alternatives: ['Jeg har levd her i to år.'],
        },
      ],
    });
    if (k?.templateCode !== 'error_correction') throw new Error('shape');
    expect(k.items).toHaveLength(1);
    expect(k.items[0]?.fixes).toEqual([{ wrong: 'år siden.', fix: 'år.', type: 'form', note: '' }]);
    expect(JSON.stringify(k)).not.toContain('Watch the tense');
  });

  it('translate: the target, the variants capped, the why — not the teacher note', () => {
    const k = key('translate_to_target', 'NO_REVIEWER', translate());
    expect(k).toEqual({
      templateCode: 'translate_to_target',
      items: [
        {
          id: 't1',
          source: 'Я живу в Осло.',
          target: 'Jeg bor i Oslo.',
          alternatives: ['Jeg lever i Oslo.'],
          why: 'bo — about where you live',
        },
      ],
    });
    const many = key('translate_to_target', 'SCORED', translate('afterGraded', ['(a|b|c|d|e|f|g|h) x']));
    if (many?.templateCode !== 'translate_to_target') throw new Error('shape');
    expect(many.items[0]?.alternatives).toHaveLength(MAX_ALTERNATIVES);
  });

  it('read_aloud read: the passage and the visible rubric lines only — never the listening note', () => {
    const k = key('read_aloud', 'NO_REVIEWER', readAloud('read'));
    expect(k).toMatchObject({
      templateCode: 'read_aloud',
      mode: 'read',
      prompts: [{ id: 'r1', label: 'Del 1', text: 'Jeg heter Kari og bor i Bergen.' }],
    });
    if (k?.templateCode !== 'read_aloud') throw new Error('shape');
    const all = ra.fromPersisted(readAloud('read').content, readAloud('read').expectedAnswers).rubric;
    expect(k.rubric).toHaveLength(all.length - 1);
    expect(k.rubric?.map((c) => c.id)).not.toContain(all[0]?.id);
    expect(JSON.stringify(k)).not.toContain('Modellsvar');
  });

  it('read_aloud monologue: no example of its own yet, so only the rubric', () => {
    const k = key('read_aloud', 'SCORED', readAloud('monologue'));
    expect(k).toMatchObject({ mode: 'monologue', prompts: [{ id: 'r1', label: 'Del 1' }] });
    if (k?.templateCode !== 'read_aloud') throw new Error('shape');
    expect(k.prompts[0]).not.toHaveProperty('model');
    expect(key('read_aloud', 'SCORED', readAloud('monologue', { showRubric: 'never' }))).toBeNull();
  });

  it('read_aloud monologue: the learner-facing model once written (1a.3b), never the note', () => {
    const k = key('read_aloud', 'NO_REVIEWER', readAloud('monologue', {}, 'Jeg heter Kari og bor i Bergen.'));
    expect(k).toMatchObject({ prompts: [{ id: 'r1', model: 'Jeg heter Kari og bor i Bergen.' }] });
    expect(JSON.stringify(k)).not.toContain('Modellsvar');
    const hidden = key('read_aloud', 'NO_REVIEWER', readAloud('monologue', { showModel: 'never' }, 'Jeg heter Kari.'));
    expect(JSON.stringify(hidden)).not.toContain('Jeg heter Kari');
  });

  it('short_answer: each answerable question with its model and why; old form — nothing', () => {
    expect(key('short_answer', 'NO_REVIEWER', shortAnswer())).toEqual({
      templateCode: 'short_answer',
      questions: [
        { id: 'q1', prompt: 'Hvor bor Kari?', model: 'Hun bor i Bergen.', why: 'Teksten sier det i første setning.' },
      ],
    });
    expect(key('short_answer', 'SCORED', { content: { question: 'Hvor?' }, expectedAnswers: {} })).toBeNull();
  });
});
