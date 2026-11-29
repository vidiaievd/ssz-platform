import {
  sampleDocument,
  toContent,
  toExpectedAnswers,
  type ReadAloudContent,
} from '@ssz/shared-kernel/read-aloud';
import { selfStudyKeyViolations } from './self-study-key-preflight.js';

// A learner without a school closes free-form work as NO_REVIEWER and compares it with the
// author's answer. These are the documents that would leave them with nothing to compare.

const codes = (templateCode: string, content: unknown, expectedAnswers: unknown = {}) =>
  selfStudyKeyViolations(templateCode, { id: 'ex-1', content, expectedAnswers }).map(
    (v) => v.ruleCode,
  );

function readAloud(edit: (doc: ReadAloudContent) => ReadAloudContent) {
  const doc = edit(sampleDocument());
  return { content: toContent(doc), expectedAnswers: toExpectedAnswers(doc) };
}

describe('selfStudyKeyViolations', () => {
  describe('writing_task', () => {
    it('passes a task with an example answer that is shown', () => {
      expect(codes('writing_task', {}, { model: 'Hei! Jeg skriver …' })).toEqual([]);
    });

    it('warns about a task with no example answer', () => {
      expect(codes('writing_task', {}, { model: '  ' })).toEqual(['SELF_STUDY_NO_KEY']);
    });

    it('warns about an example answer that is never shown', () => {
      expect(
        codes('writing_task', { settings: { showModel: 'never' } }, { model: 'Hei!' }),
      ).toEqual(['SELF_STUDY_NO_KEY']);
    });
  });

  describe('error_correction and translate', () => {
    it('pass with the default policy', () => {
      expect(codes('error_correction', {})).toEqual([]);
      expect(codes('translate_to_target', {})).toEqual([]);
      expect(codes('translate_from_target', { flow: { showRefs: 'afterSubmit' } })).toEqual([]);
    });

    it('warn when the references are never shown', () => {
      expect(codes('error_correction', { flow: { showRefs: 'never' } })).toEqual([
        'SELF_STUDY_NO_KEY',
      ]);
      expect(codes('translate_from_target', { flow: { showRefs: 'never' } })).toEqual([
        'SELF_STUDY_NO_KEY',
      ]);
    });
  });

  describe('read_aloud', () => {
    it('passes a passage to read: the text is its own example', () => {
      const { content, expectedAnswers } = readAloud((d) => d);
      expect(codes('read_aloud', content, expectedAnswers)).toEqual([]);
    });

    it('warns about a passage whose example is never shown', () => {
      const { content, expectedAnswers } = readAloud((d) => ({
        ...d,
        settings: { ...d.settings, showModel: 'never' },
      }));
      expect(codes('read_aloud', content, expectedAnswers)).toEqual(['SELF_STUDY_NO_KEY']);
    });

    it('counts the spoken prompts without an example answer', () => {
      const { content, expectedAnswers } = readAloud((d) => ({
        ...d,
        mode: 'monologue',
        prompts: d.prompts.map((p, i) => ({ ...p, model: i === 0 ? 'Jeg heter Kari.' : '' })),
      }));
      const [violation] = selfStudyKeyViolations('read_aloud', {
        id: 'ex-1',
        content,
        expectedAnswers,
      });
      expect(violation?.ruleCode).toBe('SELF_STUDY_NO_KEY');
      expect(violation?.detail).toMatch(/^\d+ of \d+ prompts have no example answer/);
    });

    it('passes a monologue whose every prompt has an example answer', () => {
      const { content, expectedAnswers } = readAloud((d) => ({
        ...d,
        mode: 'monologue',
        prompts: d.prompts.map((p) => ({ ...p, model: 'Jeg heter Kari.' })),
      }));
      expect(codes('read_aloud', content, expectedAnswers)).toEqual([]);
    });
  });

  describe('short_answer', () => {
    it('passes the new form under the default policy', () => {
      expect(codes('short_answer', { questions: [] })).toEqual([]);
    });

    it('warns when the model answers are never shown', () => {
      expect(codes('short_answer', { questions: [], settings: { showModel: 'never' } })).toEqual([
        'SELF_STUDY_NO_KEY',
      ]);
    });

    it('warns about the old one-question form, which has no model answer', () => {
      expect(codes('short_answer', { prompt: 'Hva heter du?' })).toEqual(['SELF_STUDY_NO_KEY']);
    });
  });

  it('says nothing about a template that needs no reviewer', () => {
    expect(codes('match_pairs', {})).toEqual([]);
  });
});
