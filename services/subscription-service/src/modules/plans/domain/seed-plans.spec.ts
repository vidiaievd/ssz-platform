import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { diffPlanFeatures } from './plan-diff.js';
import { Plan, type PlanAudience, type PlanFeature } from './plan.js';

interface SeedPlan {
  code: string;
  name: string;
  audience: PlanAudience;
  features: PlanFeature[];
}

const seed = JSON.parse(
  readFileSync(join(__dirname, '../../../../prisma/seed-data/plans.json'), 'utf8'),
) as { plans: SeedPlan[] };

function plan(code: string): SeedPlan {
  const found = seed.plans.find((p) => p.code === code);
  if (!found) throw new Error(`plan ${code} missing from the seed`);
  return found;
}

function feature(code: string, key: string): PlanFeature {
  const found = plan(code).features.find((f) => f.featureKey === key);
  if (!found) throw new Error(`${key} missing from ${code}`);
  return found;
}

describe('seed plan catalogue', () => {
  it.each(seed.plans.map((p) => [p.code, p]))('%s passes the same checks the admin API runs', (_code, p) => {
    const created = Plan.create({
      id: '00000000-0000-4000-8000-000000000000',
      code: p.code,
      name: p.name,
      audience: p.audience,
      features: p.features,
      createdBy: 'seed',
      now: new Date('2026-11-29T00:00:00Z'),
    });
    expect(created.isOk).toBe(true);
  });

  // Plan 90 Q6 / OPEN-QUESTIONS OQ-64: no tariff carries a model's direct review until a
  // template has passed the review gate and the per-template list exists.
  it('switches ai.review_direct off on every plan', () => {
    for (const p of seed.plans) {
      const direct = p.features.find((f) => f.featureKey === 'ai.review_direct');
      if (direct) expect({ plan: p.code, enabled: direct.enabled }).toEqual({ plan: p.code, enabled: false });
    }
  });

  // Plan 93 §4.4 (plan 91, phase 1a, step 1a.1).
  it('gives Student+ sound-level pronunciation and launch-sized limits', () => {
    expect(feature('student_plus', 'ai.voice_review_pronunciation')).toMatchObject({ enabled: true, monthlyCredits: '5000' });
    expect(feature('student_plus', 'ai.practice')).toMatchObject({ enabled: true, monthlyCredits: '6000' });
    expect(feature('student_plus', 'ai.student_assist')).toMatchObject({ enabled: true, monthlyCredits: '1500' });
  });

  it('keeps the free learner on a small rehearsal allowance and no sound-level scoring', () => {
    expect(feature('free_individual', 'ai.practice')).toMatchObject({ enabled: true, monthlyCredits: '150' });
    expect(feature('free_individual', 'ai.voice_review_pronunciation').enabled).toBe(false);
  });

  // Plan 91, 1.8-91 (OQ-141 (в), decision 7): advisory review of free-form work is a Student+
  // key with its own pool. The new version differs from the one before it (step 1a.1) by this
  // key alone, so a subscriber moved to it gains the review and nothing else.
  it('gives Student+ advisory review and changes nothing else', () => {
    const previous: PlanFeature[] = [
      { featureKey: 'ai.student_assist', enabled: true, monthlyCredits: '1500', limits: {} },
      { featureKey: 'ai.practice', enabled: true, monthlyCredits: '6000', limits: {} },
      { featureKey: 'ai.review_direct', enabled: false, monthlyCredits: null, limits: {} },
      { featureKey: 'ai.voice_review', enabled: true, monthlyCredits: '200', limits: {} },
      { featureKey: 'ai.voice_review_pronunciation', enabled: true, monthlyCredits: '5000', limits: {} },
    ];
    expect(diffPlanFeatures(previous, plan('student_plus').features)).toEqual([
      {
        featureKey: 'ai.review_advisory',
        change: 'added',
        before: null,
        after: { enabled: true, monthlyCredits: '1500', limits: {} },
      },
    ]);
  });

  it('keeps advisory review off the free learner, who rates their work themselves', () => {
    expect(feature('free_individual', 'ai.review_advisory').enabled).toBe(false);
  });

  it('refuses advisory review on a workspace plan: school learners have teachers', () => {
    const created = Plan.create({
      id: '00000000-0000-4000-8000-000000000001',
      code: 'workspace_with_advisory',
      name: 'Workspace with advisory',
      audience: 'workspace',
      features: [{ featureKey: 'ai.review_advisory', enabled: true, monthlyCredits: '100', limits: {} }],
      createdBy: 'seed',
      now: new Date('2026-12-05T00:00:00Z'),
    });
    expect(created.isOk).toBe(false);
    expect(created.isOk ? null : created.error).toMatchObject({ code: 'feature_not_for_audience', featureKey: 'ai.review_advisory' });
  });

  // Plan 96, step 1 (OQ-122 → B): a tutor on Tutor Pro may route work to the model first. The
  // new version differs from the one before it (v2, plan 90 phase 4) by this key alone, so a
  // subscriber moved to it from the panel gains the switch and nothing else.
  it('gives Tutor Pro the AI-first review modes and changes nothing else', () => {
    const previous: PlanFeature[] = [
      { featureKey: 'ai.review_draft', enabled: true, monthlyCredits: '1000', limits: {} },
      { featureKey: 'ai.student_assist', enabled: true, monthlyCredits: '1000', limits: { perLearnerMonthlyCredits: 100 } },
      { featureKey: 'ai.practice', enabled: true, monthlyCredits: '1000', limits: { perLearnerMonthlyCredits: 100 } },
      { featureKey: 'ai.authoring', enabled: true, monthlyCredits: '500', limits: {} },
      { featureKey: 'seats.students', enabled: true, monthlyCredits: null, limits: { max: 30 } },
    ];
    expect(diffPlanFeatures(previous, plan('tutor_pro').features)).toEqual([
      {
        featureKey: 'school.review_ai_policy',
        change: 'added',
        before: null,
        after: { enabled: true, monthlyCredits: null, limits: {} },
      },
    ]);
  });

  it('keeps the AI-first review modes off the free workspace', () => {
    expect(plan('free_workspace').features.find((f) => f.featureKey === 'school.review_ai_policy')).toBeUndefined();
  });
});
