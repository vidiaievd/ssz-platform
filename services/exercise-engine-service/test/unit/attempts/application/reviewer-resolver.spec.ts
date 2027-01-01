import { jest } from '@jest/globals';
import { sampleDocument, toContent, toExpectedAnswers } from '@ssz/shared-kernel/read-aloud';
import {
  advisoryReads,
  REVIEW_ADVISORY_FEATURE,
  REVIEW_DIRECT_FEATURE,
  ReviewerResolver,
  VOICE_REVIEW_FEATURE,
  VOICE_REVIEW_PRONUNCIATION_FEATURE,
  type ReviewerQuestion,
} from '../../../../src/modules/attempts/application/services/reviewer-resolver.js';
import {
  EntitlementsClientError,
  type IEntitlementsClient,
} from '../../../../src/shared/application/ports/entitlements-client.port.js';
import { Result } from '../../../../src/shared/kernel/result.js';

// Plan 79, step 2.1c — who reads free-form work, decided at submit (Q5-A).

const TRANSLATE_CONTENT = {
  dir: 'both',
  langs: { explain: 'Russisk', target: 'Norsk' },
  format: 'set',
  items: [{ id: 's1', dir: 'to_target', source: 'Я живу здесь три года.', gloss: [] }],
  ai: { on: true, checks: { grammar: true, order: true, lexis: true, register: false }, visibility: 'teacher' },
};
const TRANSLATE_ANSWERS = { items: { s1: { refs: ['Jeg har bodd her i tre år'] } } };

const question = (overrides: Partial<ReviewerQuestion> = {}): ReviewerQuestion => ({
  userId: 'user-1',
  schoolId: null,
  templateCode: 'translate_to_target',
  targetLanguage: 'nb',
  submittedAnswer: { answers: [{ itemId: 's1', text: 'Jeg bor her i tre år.' }] },
  rubricSnapshot: null,
  exercise: { content: TRANSLATE_CONTENT, expectedAnswers: TRANSLATE_ANSWERS },
  ...overrides,
});

const setup = (answer: Result<boolean, EntitlementsClientError> = Result.ok(true)) => {
  const isEnabled = jest.fn<IEntitlementsClient['isEnabled']>().mockResolvedValue(answer);
  return { resolver: new ReviewerResolver({ isEnabled }), isEnabled };
};

describe('ReviewerResolver', () => {
  it('leaves work with a school to its teacher, and asks nobody', async () => {
    const { resolver, isEnabled } = setup();
    expect(await resolver.resolve(question({ schoolId: 'school-1' }))).toBe('teacher');
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('hands self-study work to a model when the learner has the key', async () => {
    const { resolver, isEnabled } = setup(Result.ok(true));
    expect(await resolver.resolve(question())).toBe('ai');
    expect(isEnabled).toHaveBeenCalledWith({ type: 'user', id: 'user-1' }, REVIEW_DIRECT_FEATURE);
    expect(REVIEW_DIRECT_FEATURE).toBe('ai.review_direct');
  });

  it('says nobody when the key is off', async () => {
    const { resolver } = setup(Result.ok(false));
    expect(await resolver.resolve(question())).toBe('none');
  });

  it('says nobody, without asking, when the author switched AI off', async () => {
    const { resolver, isEnabled } = setup();
    const content = { ...TRANSLATE_CONTENT, ai: { ...TRANSLATE_CONTENT.ai, on: false } };
    expect(
      await resolver.resolve(question({ exercise: { content, expectedAnswers: TRANSLATE_ANSWERS } })),
    ).toBe('none');
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('says nobody, without asking, for multiple_choice — there is no review prompt', async () => {
    const { resolver, isEnabled } = setup();
    expect(await resolver.resolve(question({ templateCode: 'multiple_choice' }))).toBe('none');
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('says nobody for an old-form short_answer, which no prompt reads', async () => {
    const { resolver, isEnabled } = setup();
    const answer = await resolver.resolve(
      question({
        templateCode: 'short_answer',
        submittedAnswer: { text: 'Han bor i Oslo.' },
        exercise: { content: { question: 'Hvor bor han?' }, expectedAnswers: { accepted_answers: ['i Oslo'] } },
      }),
    );
    expect(answer).toBe('none');
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('asks for an advisory review when subscription-service does not answer — `none` would cost a paying learner', async () => {
    const { resolver } = setup(Result.fail(new EntitlementsClientError(503, 'down')));
    expect(await resolver.resolve(question())).toBe('advisory');
  });

  // Plan 91, 1.8-91, step 4: without the direct review, a text form goes to advisory mode.
  describe('advisory', () => {
    const keys = (answers: Record<string, Result<boolean, EntitlementsClientError>>) => {
      const isEnabled = jest
        .fn<IEntitlementsClient['isEnabled']>()
        .mockImplementation(async (_payer, key) => answers[key] ?? Result.ok(false));
      return { resolver: new ReviewerResolver({ isEnabled }), isEnabled };
    };

    it('reads text work in advisory mode when the plan has ai.review_advisory and not the direct review', async () => {
      const { resolver, isEnabled } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.ok(true) });
      expect(await resolver.resolve(question())).toBe('advisory');
      expect(isEnabled).toHaveBeenCalledWith({ type: 'user', id: 'user-1' }, 'ai.review_advisory');
    });

    it('keeps the direct review first — advisory is not asked about when ai.review_direct is on', async () => {
      const { resolver, isEnabled } = keys({
        [REVIEW_DIRECT_FEATURE]: Result.ok(true),
        [REVIEW_ADVISORY_FEATURE]: Result.ok(true),
      });
      expect(await resolver.resolve(question())).toBe('ai');
      expect(isEnabled).toHaveBeenCalledTimes(1);
    });

    it('reads the plan as advisory when only the advisory key is unreadable', async () => {
      const { resolver } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.fail(new EntitlementsClientError(503, 'down')) });
      expect(await resolver.resolve(question())).toBe('advisory');
    });

    it('says nobody when both keys are off', async () => {
      const { resolver } = keys({});
      expect(await resolver.resolve(question())).toBe('none');
    });

    it('does not take a school\'s work, whatever the plan', async () => {
      const { resolver } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.ok(true) });
      expect(await resolver.resolve(question({ schoolId: 'school-1' }))).toBe('teacher');
    });

    it('needs the author\'s AI switch, as the direct review does', async () => {
      const { resolver, isEnabled } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.ok(true) });
      const content = { ...TRANSLATE_CONTENT, ai: { ...TRANSLATE_CONTENT.ai, on: false } };
      expect(
        await resolver.resolve(question({ exercise: { content, expectedAnswers: TRANSLATE_ANSWERS } })),
      ).toBe('none');
      expect(isEnabled).not.toHaveBeenCalled();
    });

    it('reads the text forms only — a read_aloud is not advisory', () => {
      expect(advisoryReads('translate_to_target')).toBe(true);
      expect(advisoryReads('writing_task')).toBe(true);
      expect(advisoryReads('read_aloud')).toBe(false);
    });
  });

  // Plan 82, step 6: a `read` exercise is checked by ear, on its own keys.
  describe('read_aloud', () => {
    const reading = (edit: (doc: ReturnType<typeof sampleDocument>) => void = () => {}) => {
      const doc = sampleDocument();
      doc.review.aiStage = true;
      edit(doc);
      return question({
        templateCode: 'read_aloud',
        submittedAnswer: {
          recordings: doc.prompts.map((p, i) => ({ itemId: p.id, assetId: `asset-${i}`, seconds: 20, takes: 1 })),
        },
        exercise: { content: toContent(doc), expectedAnswers: toExpectedAnswers(doc) },
      });
    };
    const keys = (answers: Record<string, Result<boolean, EntitlementsClientError>>) => {
      const isEnabled = jest
        .fn<IEntitlementsClient['isEnabled']>()
        .mockImplementation(async (_payer, key) => answers[key] ?? Result.ok(false));
      return { resolver: new ReviewerResolver({ isEnabled }), isEnabled };
    };

    it('hands the reading to the voice check when the learner has its key', async () => {
      const { resolver, isEnabled } = keys({ [VOICE_REVIEW_FEATURE]: Result.ok(true) });
      expect(await resolver.resolve(reading())).toBe('ai');
      expect(isEnabled).toHaveBeenCalledTimes(1);
      expect(isEnabled).toHaveBeenCalledWith({ type: 'user', id: 'user-1' }, 'ai.voice_review');
    });

    it('takes the pronunciation level alone as a key too', async () => {
      const { resolver, isEnabled } = keys({ [VOICE_REVIEW_PRONUNCIATION_FEATURE]: Result.ok(true) });
      expect(await resolver.resolve(reading())).toBe('ai');
      expect(isEnabled).toHaveBeenLastCalledWith({ type: 'user', id: 'user-1' }, 'ai.voice_review_pronunciation');
    });

    it('says nobody when neither key is on, and never asks for the text review', async () => {
      const { resolver, isEnabled } = keys({ [REVIEW_DIRECT_FEATURE]: Result.ok(true) });
      expect(await resolver.resolve(reading())).toBe('none');
      expect(isEnabled.mock.calls.map(([, key]) => key)).toEqual(['ai.voice_review', 'ai.voice_review_pronunciation']);
    });

    it('routes as before when a key that could decide it is unreadable', async () => {
      const { resolver } = keys({ [VOICE_REVIEW_FEATURE]: Result.fail(new EntitlementsClientError(503, 'down')) });
      expect(await resolver.resolve(reading())).toBe('ai');
    });

    it.each<[string, (doc: ReturnType<typeof sampleDocument>) => void]>([
      ['the AI stage is off', (doc) => void (doc.review.aiStage = false)],
      ['the transcript check is off', (doc) => void (doc.review.ai.transcript = false)],
      ['a prompt has no passage', (doc) => void (doc.prompts[1]!.text = '  ')],
    ])('says nobody, without asking, when %s', async (_why, edit) => {
      const { resolver, isEnabled } = keys({ [VOICE_REVIEW_FEATURE]: Result.ok(true) });
      expect(await resolver.resolve(reading(edit))).toBe('none');
      expect(isEnabled).not.toHaveBeenCalled();
    });

    // Plan 104, К1: a live answer has one road — advice, on the key the text forms use.
    describe.each(['dialogue', 'monologue'] as const)('a %s', (mode) => {
      const speaking = (edit: (doc: ReturnType<typeof sampleDocument>) => void = () => {}) =>
        reading((doc) => {
          doc.mode = mode;
          for (const p of doc.prompts) {
            p.text = '';
            p.turn = { situation: 'På jobben.', partner: 'Er du ferdig?' };
            p.plan = [{ id: 'a', text: 'Hva du gjorde i går', required: true }];
          }
          edit(doc);
        });

      it('goes to advisory mode on ai.review_advisory, and no other key is asked', async () => {
        const { resolver, isEnabled } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.ok(true) });
        expect(await resolver.resolve(speaking())).toBe('advisory');
        expect(isEnabled.mock.calls.map(([, key]) => key)).toEqual(['ai.review_advisory']);
      });

      it('says nobody on a plan with the voice check and the direct review alone', async () => {
        const { resolver } = keys({ [VOICE_REVIEW_FEATURE]: Result.ok(true), [REVIEW_DIRECT_FEATURE]: Result.ok(true) });
        expect(await resolver.resolve(speaking())).toBe('none');
      });

      it('asks for the review when subscription-service does not answer', async () => {
        const { resolver } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.fail(new EntitlementsClientError(503, 'down')) });
        expect(await resolver.resolve(speaking())).toBe('advisory');
      });

      it('stays with the teacher at a school', async () => {
        const { resolver, isEnabled } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.ok(true) });
        expect(await resolver.resolve({ ...speaking(), schoolId: 'school-1' })).toBe('teacher');
        expect(isEnabled).not.toHaveBeenCalled();
      });

      it.each<[string, (doc: ReturnType<typeof sampleDocument>) => void]>([
        ['the AI stage is off', (doc) => void (doc.review.aiStage = false)],
        ['the transcript is off', (doc) => void (doc.review.ai.transcript = false)],
        [
          'a prompt has nothing to answer',
          (doc) => {
            doc.prompts[1]!.turn = { situation: 'x', partner: ' ' };
            doc.prompts[1]!.plan = [];
          },
        ],
      ])('says nobody, without asking, when %s', async (_why, edit) => {
        const { resolver, isEnabled } = keys({ [REVIEW_ADVISORY_FEATURE]: Result.ok(true) });
        expect(await resolver.resolve(speaking(edit))).toBe('none');
        expect(isEnabled).not.toHaveBeenCalled();
      });
    });
  });
});
