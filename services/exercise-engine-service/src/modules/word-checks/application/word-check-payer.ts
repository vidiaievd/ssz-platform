import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  ENTITLEMENT_LIMITS_CLIENT,
  type IEntitlementLimitsClient,
} from '../../../shared/application/ports/entitlements-client.port.js';
import { Result } from '../../../shared/kernel/result.js';
import { SoundSessionPayer, type PayerTerms, type PayerUnknown } from '../../sound-sessions/application/session-payer.js';

const AI_PRACTICE_FEATURE = 'ai.practice';
const PLAN_LEARNER_LIMIT = 'perLearnerMonthlyCredits';

/**
 * Who pays for a dictionary word's take, and within what (plan 106, К3): the pronunciation
 * session's rule — the learner's school when it lets its learners check with a model, else the
 * learner — with the learner's monthly ceiling at that school, lowered to its plan's as the check
 * before hand-in lowers it. On their own plan the learner has the whole pool; the gate holds it.
 *
 * Fails rather than guessing: a take must not be charged to the learner because
 * organization-service blinked, nor go past the school's ceiling because its plan was unreadable.
 */
@Injectable()
export class WordCheckPayer {
  private readonly logger = new Logger(WordCheckPayer.name);

  constructor(
    private readonly payers: SoundSessionPayer,
    @Inject(ENTITLEMENT_LIMITS_CLIENT) private readonly entitlements: IEntitlementLimitsClient,
  ) {}

  async termsFor(userId: string): Promise<Result<PayerTerms, PayerUnknown>> {
    const terms = await this.payers.termsForLearner(userId);
    if (terms.isFail || terms.value.schoolId === null) return terms;
    const { schoolId, perLearnerMonthlyCredits } = terms.value;
    const plan = await this.entitlements.feature({ type: 'workspace', id: schoolId }, AI_PRACTICE_FEATURE);
    if (plan.isFail) {
      this.logger.warn(`${AI_PRACTICE_FEATURE} of school ${schoolId} unreadable: ${plan.error.message}`);
      return Result.fail({ code: 'PAYER_UNKNOWN', detail: plan.error.message });
    }
    return Result.ok({ schoolId, perLearnerMonthlyCredits: lowerOf(perLearnerMonthlyCredits, plan.value.limits[PLAN_LEARNER_LIMIT] ?? null) });
  }
}

/** The lower of two ceilings, null standing for "none from this side". */
function lowerOf(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}
