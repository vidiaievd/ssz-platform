jest.mock('../../infrastructure/database/prisma.service.js', () => ({
  PrismaService: class {},
}));
// The package exports only an ESM entry, which this CommonJS jest cannot resolve.
jest.mock(
  '@ssz/contracts',
  () => ({
    settleMessage: (ch: { ack(m: unknown): void; nack(m: unknown, a?: boolean, r?: boolean): void }, m: unknown, how: string) =>
      how === 'ack' ? ch.ack(m) : ch.nack(m, false, how === 'requeue'),
    userDataExportSection: (service: string, userId: string, content: object) => ({
      service,
      formatVersion: 1,
      userId,
      generatedAt: 'now',
      ...content,
    }),
  }),
  { virtual: true },
);

// Prisma's Decimal from the runtime package: the generated client by value breaks CommonJS jest.
import { Decimal } from '@prisma/client-runtime-utils';
import { ExportUserDataHandler } from './application/queries/export-user-data.handler.js';
import { ExportUserDataQuery } from './application/queries/export-user-data.query.js';
import { UserDataExportPrismaReader } from './infrastructure/persistence/user-data-export.prisma.reader.js';

// Plan 96, step 14.

const at = new Date('2026-11-01T10:00:00Z');

function setup(rows: Partial<Record<string, unknown[]>> = {}) {
  const table = (name: string) => ({ findMany: jest.fn().mockResolvedValue(rows[name] ?? []) });
  const prisma = {
    aiCall: table('aiCall'),
    assistFeedback: table('assistFeedback'),
    aiPayerPolicy: table('aiPayerPolicy'),
    tonemeMeasurement: table('tonemeMeasurement'),
  };
  return { prisma, reader: new UserDataExportPrismaReader(prisma as never) };
}

const call = {
  id: 'call-1',
  capability: 'practice',
  payerType: 'workspace',
  payerId: 'school-1',
  actorUserId: 'u1',
  actorRole: 'student',
  surface: 'precheck',
  providerId: 'prov-1',
  modelId: 'model-1',
  promptVersion: 'practice@2',
  inputTokens: 900,
  outputTokens: 120,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  audioMs: null,
  characters: null,
  costMicros: 1234n,
  currency: 'USD',
  credits: new Decimal('0.123400'),
  latencyMs: 2100,
  outcome: 'success',
  errorCode: null,
  fallbackUsed: false,
  attempts: [{ role: 'primary' }],
  exerciseId: 'ex-1',
  checkId: 'check-1',
  createdAt: at,
};

describe('UserDataExportPrismaReader', () => {
  it('answers empty sections for a user never seen, without asking for measurements', async () => {
    const { prisma, reader } = setup();

    expect(await reader.read('u1')).toEqual({
      sections: { aiCalls: [], assistantFeedback: [], tonemeMeasurements: [], aiPolicy: [] },
      assets: [],
    });
    expect(prisma.aiCall.findMany).toHaveBeenCalledWith({
      where: { OR: [{ actorUserId: 'u1' }, { payerType: 'user', payerId: 'u1' }] },
      orderBy: { createdAt: 'asc' },
    });
    expect(prisma.assistFeedback.findMany).toHaveBeenCalledWith({ where: { userId: 'u1' }, orderBy: { createdAt: 'asc' } });
    expect(prisma.aiPayerPolicy.findMany).toHaveBeenCalledWith({ where: { payerType: 'user', payerId: 'u1' } });
    expect(prisma.tonemeMeasurement.findMany).not.toHaveBeenCalled();
  });

  it('gives the spend in credits and leaves out ids, the route and the platform cost', async () => {
    const { reader } = setup({ aiCall: [call] });

    const { sections } = await reader.read('u1');

    expect(sections.aiCalls).toEqual([
      {
        capability: 'practice',
        surface: 'precheck',
        payerType: 'workspace',
        payerId: 'school-1',
        actorRole: 'student',
        outcome: 'success',
        errorCode: null,
        credits: '0.123400',
        inputTokens: 900,
        outputTokens: 120,
        audioMs: null,
        characters: null,
        exerciseId: 'ex-1',
        createdAt: at,
      },
    ]);
    const text = JSON.stringify(sections, (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    for (const hidden of ['call-1', 'model-1', 'prov-1', 'practice@2', 'check-1', 'primary', 'USD']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('reads the toneme measurements of the user’s calls only', async () => {
    const { prisma, reader } = setup({
      aiCall: [call],
      tonemeMeasurement: [
        {
          aiCallId: 'call-1',
          language: 'nb',
          word: 'bønder',
          tone: 1,
          learnerScore: 1.2,
          learnerFrameRange: 6.1,
          referenceScore: 0.8,
          referenceFrameRange: 5,
          referenceVoice: 'nb-NO-FinnNeural',
          verdict: 'like_reference',
          sessionId: 'sess-1',
          measuredAt: at,
        },
      ],
    });

    const { sections } = await reader.read('u1');

    expect(prisma.tonemeMeasurement.findMany).toHaveBeenCalledWith({
      where: { aiCallId: { in: ['call-1'] } },
      orderBy: { measuredAt: 'asc' },
    });
    expect(sections.tonemeMeasurements).toEqual([
      {
        language: 'nb',
        word: 'bønder',
        tone: 1,
        learnerScore: 1.2,
        learnerFrameRange: 6.1,
        verdict: 'like_reference',
        measuredAt: at,
      },
    ]);
  });

  it('keeps the learner’s own words of feedback and their policy, not who changed it', async () => {
    const { reader } = setup({
      assistFeedback: [{ callId: 'call-1', userId: 'u1', helpful: false, reason: 'Too long', createdAt: at }],
      aiPayerPolicy: [
        { payerType: 'user', payerId: 'u1', aiEnabled: false, allowedRegions: ['eu'], updatedBy: 'admin-1', updatedAt: at },
      ],
    });

    const { sections } = await reader.read('u1');

    expect(sections.assistantFeedback).toEqual([{ helpful: false, reason: 'Too long', createdAt: at }]);
    expect(sections.aiPolicy).toEqual([{ aiEnabled: false, allowedRegions: ['eu'], updatedAt: at }]);
  });
});

describe('ExportUserDataHandler', () => {
  it("wraps the reader's rows into ai's section", async () => {
    const reader = { read: jest.fn().mockResolvedValue({ sections: { aiCalls: [] }, assets: [] }) };

    const section = await new ExportUserDataHandler(reader).execute(new ExportUserDataQuery('u1'));

    expect(reader.read).toHaveBeenCalledWith('u1');
    expect(section).toEqual({
      service: 'ai',
      formatVersion: 1,
      userId: 'u1',
      generatedAt: 'now',
      sections: { aiCalls: [] },
      assets: [],
    });
  });
});
