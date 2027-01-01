import type { Payer } from '../../../../access/domain/payer.js';

/**
 * What a learner's rehearsals under one payer (a school, or their own plan) have used, from the ledger (plan 84, step 3). A
 * check counts once a model answered one of its calls — whatever it cost; credits count
 * whatever the outcome, since a failed call that was billed was still paid for.
 */
export interface PracticeUsage {
  /** Checks of this exercise by this learner at this school, ever: a new attempt does not reset it. */
  exerciseChecks: number;
  /** Credits this learner spent over the window on what the monthly limit covers (`LEARNER_CAPPED_SURFACES`), in micro-credits. */
  learnerMicro: bigint;
  /** Of those, the rehearsals' share; what an average check costs is read from it. */
  checksMicro: bigint;
  /** Checks counted in that window. */
  learnerChecks: number;
}

export interface IPracticeUsageReader {
  /** Throws when the ledger cannot be read. */
  usage(query: { payer: Payer; userId: string; exerciseId: string; from: Date; to: Date }): Promise<PracticeUsage>;
  /** `learnerMicro` alone, for a caller with no exercise behind it (plan 106). Throws when the ledger cannot be read. */
  spentMicro(query: { payer: Payer; userId: string; from: Date; to: Date }): Promise<bigint>;
}

export const PRACTICE_USAGE_READER = Symbol('IPracticeUsageReader');
