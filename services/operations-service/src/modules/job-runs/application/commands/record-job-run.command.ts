import type { OpsJobService } from '@ssz/contracts';

/** One `ops.job.reported` as it came: the service is the exchange's (or this service's own), payload unchecked. */
export class RecordJobRunCommand {
  constructor(
    readonly fromService: OpsJobService,
    readonly payload: unknown,
  ) {}
}

export type RecordJobRunResult = 'recorded' | 'duplicate' | 'malformed';
