import { capabilitiesOfPool, featureKeyOf, featureOf, isStale, quotaPoolOf, supersedes, type PayerEntitlements } from './entitlement.js';

const snap = (version: number, validUntil: string, features: PayerEntitlements['features'] = {}): PayerEntitlements => ({
  features,
  periodStart: new Date('2026-10-21T00:00:00Z'),
  periodEnd: new Date('2026-11-21T00:00:00Z'),
  validUntil: new Date(validUntil),
  version,
});

describe('supersedes', () => {
  it('lets a higher version win whatever its validUntil', () => {
    expect(supersedes(snap(3, '2026-10-22T00:00:00Z'), snap(2, '2026-11-21T00:00:00Z'))).toBe(true);
    expect(supersedes(snap(2, '2026-11-21T00:00:00Z'), snap(3, '2026-10-22T00:00:00Z'))).toBe(false);
  });

  it('at one version, keeps the later validUntil — a fresh read beats the stale event', () => {
    expect(supersedes(snap(2, '2026-11-21T00:00:00Z'), snap(2, '2026-10-22T00:00:00Z'))).toBe(true);
    expect(supersedes(snap(2, '2026-10-22T00:00:00Z'), snap(2, '2026-11-21T00:00:00Z'))).toBe(false);
  });

  it('takes a redelivery of the same snapshot as a harmless rewrite', () => {
    expect(supersedes(snap(2, '2026-11-21T00:00:00Z'), snap(2, '2026-11-21T00:00:00Z'))).toBe(true);
  });
});

describe('isStale', () => {
  it('is stale from validUntil on', () => {
    const s = snap(1, '2026-10-22T00:00:00Z');
    expect(isStale(s, new Date('2026-10-21T23:59:59Z'))).toBe(false);
    expect(isStale(s, new Date('2026-10-22T00:00:00Z'))).toBe(true);
  });
});

describe('featureOf', () => {
  it('gives the feature with the snapshot period, and null for a key the tariff lacks', () => {
    const s = snap(1, '2026-11-21T00:00:00Z', {
      'ai.review_draft': { enabled: false, monthlyCredits: '100', limits: {} },
    });
    expect(featureOf(s, 'ai.review_draft')).toEqual({
      enabled: false,
      monthlyCredits: '100',
      limits: {},
      periodStart: s.periodStart,
      periodEnd: s.periodEnd,
    });
    expect(featureOf(s, 'ai.practice')).toBeNull();
  });
});

describe('quota pools (plan 84)', () => {
  it('sells a voice rehearsal under the text rehearsal’s key and pool', () => {
    expect(featureKeyOf('practice_voice')).toBe('ai.practice');
    expect(quotaPoolOf('practice_voice')).toBe('practice');
    expect(capabilitiesOfPool('practice')).toEqual([
      'practice',
      'practice_voice',
      'pronunciation_explain',
      'toneme_check',
    ]);
  });

  it('sells a toneme check of a pronunciation drill under the rehearsal’s key (plan 88, step 8.3)', () => {
    expect(featureKeyOf('toneme_check')).toBe('ai.practice');
    expect(quotaPoolOf('toneme_check')).toBe('practice');
  });

  it('sells the explanation of a handed-in reading’s sounds under the pronunciation level (plan 88, step 5c.2)', () => {
    expect(featureKeyOf('voice_review_explain')).toBe('ai.voice_review_pronunciation');
    expect(capabilitiesOfPool('voice_review_pronunciation')).toEqual(['voice_review_pronunciation', 'voice_review_explain']);
  });

  it('sells the phrase marks suggested to the prosody editor under ai.authoring (plan 86, step 5c)', () => {
    expect(featureKeyOf('prosody_markup')).toBe('ai.authoring');
    expect(capabilitiesOfPool('authoring')).toEqual(['authoring', 'prosody_markup']);
  });

  it('sells a live answer’s review and both its hearings under the advisory review’s key (plan 104, Р6)', () => {
    expect(featureKeyOf('speech_review')).toBe('ai.review_advisory');
    expect(featureKeyOf('speech_review_hearing')).toBe('ai.review_advisory');
    expect(capabilitiesOfPool('review_advisory')).toEqual([
      'review_advisory',
      'speech_review',
      'speech_review_hearing',
      'speech_review_second_hearing',
    ]);
  });

  it('keeps every other agent its own key and pool', () => {
    expect(featureKeyOf('review_draft')).toBe('ai.review_draft');
    expect(capabilitiesOfPool('voice_review')).toEqual(['voice_review']);
  });
});
