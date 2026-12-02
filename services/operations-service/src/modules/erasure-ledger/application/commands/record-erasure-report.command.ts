import type { UserDataService } from '@ssz/contracts';

/** A service's `ops.user.erased`, as it came: the service is the exchange's, the payload is unchecked. */
export class RecordErasureReportCommand {
  constructor(
    readonly eventId: string,
    readonly fromService: UserDataService,
    readonly payload: unknown,
  ) {}
}
