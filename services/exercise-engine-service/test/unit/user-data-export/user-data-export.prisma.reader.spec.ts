import { jest } from '@jest/globals';
import {
  UserDataExportPrismaReader,
  assetIdsIn,
} from '../../../src/modules/user-data-export/infrastructure/persistence/user-data-export.prisma.reader.js';

const at = new Date('2026-11-01T10:00:00Z');
const later = new Date('2026-11-01T10:05:00Z');

function attempt(overrides: Record<string, unknown> = {}) {
  return {
    id: 'att-1',
    userId: 'u1',
    exerciseId: 'ex-1',
    templateCode: 'read_aloud',
    exercisePath: { course: 'Norsk', module: 'Leksjon 1', exercise: 'Les høyt' },
    status: 'ROUTED_FOR_REVIEW',
    submittedAnswer: {
      recordings: [
        { itemId: 'p1', assetId: 'rec-1', seconds: 12, takes: 2, discarded: [{ assetId: 'rec-0', seconds: 9 }] },
      ],
    },
    draftAnswer: { recordings: [{ itemId: 'p1', assetId: 'rec-1' }] },
    answeredQuestions: null,
    validationDetails: { expected: 'the key' },
    probeDraw: [{ n: 1, wordId: 'secret-word' }],
    answerHash: 'hash-1',
    reviewedByUserId: 'teacher-1',
    reviewClaimedBy: 'teacher-2',
    startedAt: at,
    submittedAt: later,
    draftSavedAt: null,
    aiDrafts: [
      {
        id: 'd1',
        capability: 'voice_review',
        status: 'READY',
        items: [],
        summary: 'Good',
        reading: { passPercent: 80 },
        aiCallId: 'call-1',
        promptVersion: 'v3',
        outcomes: { draftDiscarded: false },
        createdAt: later,
      },
    ],
    ...overrides,
  };
}

function setup(attempts: unknown[] = [], probes: unknown[] = []) {
  const prisma = {
    attempt: { findMany: jest.fn<(args: unknown) => Promise<unknown[]>>().mockResolvedValue(attempts) },
    probeTask: { findMany: jest.fn<(args: unknown) => Promise<unknown[]>>().mockResolvedValue(probes) },
  };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

describe('UserDataExportPrismaReader', () => {
  it('answers empty sections for a user never seen', async () => {
    const { prisma, reader } = setup();

    expect(await reader.read('u1')).toEqual({ sections: { attempts: [], probes: [] }, assets: [] });
    expect(prisma.attempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1' } }));
    expect(prisma.probeTask.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1' } }));
  });

  it('exports the work and its reviews, never a key, a teacher or the ledger', async () => {
    const { reader } = setup(
      [attempt()],
      [
        {
          id: 'probe-1',
          userId: 'u1',
          subjectAtomType: 'GRAMMAR_ATOM',
          subjectAtomId: 'nb:v2',
          content: { gaps: ['secret'] },
          expectedAnswers: { g1: 'secret-answer' },
          createdAt: at,
          expiresAt: later,
        },
      ],
    );

    const { sections } = await reader.read('u1');

    expect(sections.attempts).toEqual([
      expect.objectContaining({
        id: 'att-1',
        submittedAnswer: attempt().submittedAnswer,
        aiReviews: [expect.objectContaining({ capability: 'voice_review', summary: 'Good' })],
      }),
    ]);
    expect(sections.probes).toEqual([expect.objectContaining({ subjectAtomId: 'nb:v2' })]);
    const text = JSON.stringify(sections);
    for (const hidden of ['the key', 'secret-word', 'hash-1', 'teacher-1', 'teacher-2', 'call-1', 'draftDiscarded', 'secret-answer', '"secret"']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('exports AI’s advice with what it heard, without the ledger’s ids (plan 104)', async () => {
    const speech = {
      points: 6,
      max: 6,
      criteria: [],
      prompts: [{ itemId: 'p1', status: 'reviewed', words: [{ text: 'hei', agreed: true, other: null }], marks: [], points: 6, max: 6 }],
    };
    const { reader } = setup([
      attempt({
        aiAdvisory: {
          status: 'ready',
          requestedAt: at.toISOString(),
          summary: 'Bra.',
          items: [],
          speech,
          speechMarks: [{ itemKey: 'p1', taskKey: 'be.raad', result: 'yes', reason: 'Du ba om råd.' }],
          aiCallId: 'call-9',
          providerId: 'provider-9',
          modelId: 'model-9',
          promptVersion: 'speech_review@1',
        },
      }),
    ]);

    const { sections } = await reader.read('u1');

    expect(sections.attempts).toEqual([
      expect.objectContaining({
        aiAdvisory: expect.objectContaining({ summary: 'Bra.', speech, speechMarks: [expect.objectContaining({ result: 'yes' })] }),
      }),
    ]);
    const text = JSON.stringify(sections);
    for (const hidden of ['call-9', 'provider-9', 'model-9', 'speech_review@1']) expect(text).not.toContain(hidden);
  });

  it('turns every recording in the answers into one asset reference', async () => {
    const { reader } = setup([attempt()]);

    const { assets } = await reader.read('u1');

    expect(assets).toEqual([
      { assetId: 'rec-1', section: 'attempts', kind: 'submission_recording', createdAt: later.toISOString(), label: 'Les høyt' },
      { assetId: 'rec-0', section: 'attempts', kind: 'submission_recording', createdAt: later.toISOString(), label: 'Les høyt' },
    ]);
  });

  it('assetIdsIn finds ids at any depth and ignores other keys', () => {
    expect(assetIdsIn({ a: [{ assetId: 'x' }, { nested: { assetId: 'y', imageId: 'z' } }], assetId: '' })).toEqual(['x', 'y']);
    expect(assetIdsIn(null)).toEqual([]);
  });
});
