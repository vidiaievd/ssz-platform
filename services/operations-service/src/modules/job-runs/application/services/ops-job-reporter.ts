import { OpsJobReporter } from '@ssz/contracts';

/**
 * operations-service's own job reports (`operations.data_export_cleanup`): the same reporter as every
 * other service's, only its `publish` stores the run here directly instead of going round the broker.
 */
export const OPS_JOB_REPORTER = Symbol('OPS_JOB_REPORTER');

export type { OpsJobReporter };
