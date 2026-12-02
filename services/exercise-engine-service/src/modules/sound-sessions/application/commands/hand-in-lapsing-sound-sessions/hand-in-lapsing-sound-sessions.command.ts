/**
 * Hand in the open pronunciation sessions whose probe runs out within `aheadMs` of `now`
 * (plan 96, step 6), at most `limit` of them in one pass.
 */
export class HandInLapsingSoundSessionsCommand {
  constructor(
    public readonly now: Date,
    public readonly aheadMs: number,
    public readonly limit: number,
  ) {}
}
