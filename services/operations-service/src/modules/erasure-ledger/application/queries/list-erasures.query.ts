import type { ErasureStatus } from '../../domain/erasure.js';

/** The erasure ledger for the admin page (plan 96, step 17): open ones first, the overdue leading. */
export class ListErasuresQuery {
  constructor(
    readonly status: ErasureStatus | null,
    readonly page: number,
    readonly limit: number,
  ) {}
}

/** One user's erasure with every service's report (plan 96, step 17). */
export class GetErasureQuery {
  constructor(readonly userId: string) {}
}
