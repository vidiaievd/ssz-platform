import type { CapabilityDefinition } from '../domain/capability.js';
import { REVIEW_DIRECT_PROMPT_VERSIONS } from '../review-direct/prompts/prompts.js';

/**
 * A review of a free-form answer for a learner without a school whose tariff has
 * `ai.review_advisory` but not `ai.review_direct` (plan 91, 1.8-91): the model's verdict closes
 * nothing — the attempt is already `NO_REVIEWER` — and only suggests a rating the learner
 * confirms or changes. The prompts are `review_direct`'s (audience `self_study`), not a copy:
 * the binding names a `review_direct@N` version. Its own code, so its own binding, ledger
 * rows and credit pool — the key is `ai.review_advisory`.
 */
export const REVIEW_ADVISORY: CapabilityDefinition = {
  code: 'review_advisory',
  description: "Review of a free-form answer for a learner alone, suggesting the rating the learner confirms",
  requiredFeatures: { structuredOutput: 'json_mode' },
  promptVersions: REVIEW_DIRECT_PROMPT_VERSIONS,
};
