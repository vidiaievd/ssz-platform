import type { OpsJobRun, UserErasedPayload } from '@ssz/contracts';

/**
 * Reports to operations-service (plan 96): written to the outbox, relayed to `subscription.events`.
 * A report only tells — callers log a failure and carry on, it must never fail the work it describes.
 */
export interface IOpsReports {
  /** `ops.user.erased` — this service finished its share of `auth.user.deleted`. */
  userErased(report: UserErasedPayload): Promise<void>;
}

export const OPS_REPORTS = Symbol('OPS_REPORTS');

/**
 * Reports a job's run (`ops.job.reported`, plan 96, step 17). Never throws and holds back quiet runs to
 * one an hour — the contract's `OpsJobReporter` behind it.
 */
export interface IOpsJobReporter {
  report(job: string, run: OpsJobRun): Promise<boolean>;
}

export const OPS_JOB_REPORTER = Symbol('OPS_JOB_REPORTER');
