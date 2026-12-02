import type { LostAttemptRow, SpendRow } from '../../domain/platform-spend.js';

/** The call ledger, grouped for the platform's spend. */
export interface ISpendReader {
  /**
   * Calls a model answered or was tried on in [start, end), grouped by UTC day, model, provider,
   * capability and currency. Calls that reached no model (refused by the gate) are left out.
   */
  rows(start: Date, end: Date): Promise<SpendRow[]>;

  /**
   * Failed attempts on the route of those calls (plan 96, П-20), grouped by UTC day of the call, the
   * attempt's own model, capability and currency — whatever the call's outcome: a primary that failed
   * before the fallback answered is a loss too.
   */
  lostAttempts(start: Date, end: Date): Promise<LostAttemptRow[]>;
}

export const SPEND_READER = Symbol('SPEND_READER');
