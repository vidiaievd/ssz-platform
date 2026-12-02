import type { OpsJobRun } from '@ssz/contracts';

/**
 * Reports a job's run to operations-service (`ops.job.reported`, plan 96, step 17). Never throws and
 * holds back quiet runs to one an hour — the contract's `OpsJobReporter` behind it.
 */
export interface IOpsJobReporter {
  report(job: string, run: OpsJobRun): Promise<boolean>;
}

export const OPS_JOB_REPORTER = Symbol('OPS_JOB_REPORTER');
