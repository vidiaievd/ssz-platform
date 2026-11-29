import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
});
