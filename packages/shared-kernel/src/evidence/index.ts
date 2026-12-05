// How much one answer actually proves — plan 36 §B.1, shared by the scheduler that
// clamps a rating and the projection that weighs the same attempt (plan 55 §3.9).

export type { AnswerForm, EvidenceInput, EvidenceStrength, ReviewRatingValue } from './evidence-strength.js';
export {
  ADVISORY_CONFIRMED,
  clampByEvidence,
  evidenceStrength,
  ratesAtomsItself,
  ratingRank,
  weaker,
} from './evidence-strength.js';

// What one answer proves about one atom inside it — plan 63 phase 5.
export type { AtomEvidenceInput, AtomModality, AtomRole } from './atom-evidence.js';
export { atomEvidenceStrength, strongerClaim } from './atom-evidence.js';
