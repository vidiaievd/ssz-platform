jest.mock('../../../infrastructure/database/prisma.service.js', () => ({ PrismaService: class {} }));

import type { GateGrant } from '../../access/application/access-gate.js';
import type { AdmissionFailure, AiGateway } from '../../gateway/application/ai-gateway.js';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { Result } from '../../../shared/kernel/result.js';
import { LearnerMonth } from './application/learner-month.js';
import type { IPracticeUsageReader } from './application/ports/practice-usage.reader.js';
import { remainingAfter } from './application/precheck/precheck-limits.js';
import { WordCheckAccessHandler } from './application/word-check-access/word-check-access.handler.js';
import { WordCheckAccessQuery } from './application/word-check-access/word-check-access.query.js';
import { PrismaPracticeUsageReader } from './infrastructure/prisma-practice-usage.reader.js';

const LEARNER = 'b0000000-0000-4000-8000-000000000002';
const SCHOOL = 'f3ced490-5f8b-4d04-bd05-45ab1a101ff8';
const GRANT = { allowedRegions: null, feature: null, quota: null } as unknown as GateGrant;

function setup(standing: Result<GateGrant, AdmissionFailure> = Result.ok(GRANT), spentMicro = 0n) {
  const asked: unknown[] = [];
  const gateway = {
    standing: async (capability: string, payer: unknown) => {
      asked.push([capability, payer]);
      return standing;
    },
  } as unknown as AiGateway;
  const month = new LearnerMonth({ spentMicro: async () => spentMicro } as unknown as IPracticeUsageReader);
  const handler = new WordCheckAccessHandler(gateway, month);
  const ask = (schoolId: string | null = null, cap: number | null = null) => handler.execute(new WordCheckAccessQuery(LEARNER, schoolId, cap));
  return { ask, asked };
}

describe('WordCheckAccessHandler (plan 106, К3)', () => {
  it('says the learner may, and in which languages, asking the gate for the payer', async () => {
    const own = setup();
    expect(await own.ask()).toEqual({ status: 'available', languages: ['nb'] });
    expect(own.asked).toEqual([['practice_voice', { type: 'user', id: LEARNER }]]);
    const school = setup();
    await school.ask(SCHOOL, 50);
    expect(school.asked).toEqual([['practice_voice', { type: 'workspace', id: SCHOOL }]]);
  });

  it('names when a spent pool or a spent month renews', async () => {
    const renews = new Date('2027-01-15T00:00:00.000Z');
    const pool = setup(Result.fail({ kind: 'refused', code: 'quota_exhausted', periodEnd: renews } as AdmissionFailure));
    expect(await pool.ask()).toEqual({ status: 'refused', reason: 'pool_empty', periodEnd: renews.toISOString() });
    const month = await setup(Result.ok(GRANT), 50_000_000n).ask(SCHOOL, 50);
    expect(month).toMatchObject({ status: 'refused', reason: 'learner_limit', periodEnd: expect.any(String) });
  });

  it.each([
    ['a plan without the key', { kind: 'refused', code: 'not_entitled' }, { status: 'refused', reason: 'not_available' }],
    ['a school that is not active', { kind: 'refused', code: 'school_not_active' }, { status: 'refused', reason: 'not_available' }],
    ['the agent switched off', { kind: 'disabled', binding: null }, { status: 'refused', reason: 'not_available' }],
    ['a tariff that cannot be read', { kind: 'gate_unavailable' }, { status: 'failed', errorCode: 'gate_unavailable' }],
  ])('answers %s', async (_name, failure, expected) => {
    expect(await setup(Result.fail(failure as AdmissionFailure)).ask()).toEqual(expected);
  });
});

describe("the learner's month counts words' takes beside rehearsals (plan 106, К3)", () => {
  const decimal = (value: string) => ({ toFixed: () => value });

  it('sums both surfaces for the limit, and only rehearsals for what a check costs', async () => {
    const surfaces: unknown[] = [];
    const prisma = {
      aiCall: {
        groupBy: async () => [{ checkId: 'c1' }, { checkId: 'c2' }],
        aggregate: async ({ where }: { where: { surface: unknown } }) => {
          surfaces.push(where.surface);
          return { _sum: { credits: decimal(typeof where.surface === 'string' ? '4.000000' : '10.000000') } };
        },
      },
    } as unknown as PrismaService;
    const usage = await new PrismaPracticeUsageReader(prisma).usage({
      payer: { type: 'workspace', id: SCHOOL },
      userId: LEARNER,
      exerciseId: 'c0000000-0000-5000-8000-000000000003',
      from: new Date(0),
      to: new Date(1),
    });
    expect(surfaces).toEqual(expect.arrayContaining(['precheck', { in: ['precheck', 'word_check'] }]));
    expect(usage).toEqual({ exerciseChecks: 2, learnerMicro: 10_000_000n, checksMicro: 4_000_000n, learnerChecks: 2 });
    // 20 − 10 = 10 credits left at 2 a check (4 over 2 checks), not at 5.
    expect(remainingAfter({ perExercise: null, perLearnerMonthlyCredits: 20 }, usage)).toMatchObject({
      learnerCredits: '10.000000',
      learnerChecksApprox: 5,
    });
  });
});
