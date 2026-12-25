import type { AdvisoryRow } from '../../../domain/ai-advisory.js';

/** The learner disagrees with one row of the advisory review, or takes it back (plan 104, К4). */
export class DisputeAdvisoryCommand {
  constructor(
    readonly attemptId: string,
    readonly userId: string,
    readonly row: AdvisoryRow,
    /** Position in the review's `remarks` or `speechMarks`. */
    readonly index: number,
    readonly disputed: boolean,
  ) {}
}
