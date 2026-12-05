/**
 * A learner's free-form work a model reads in advisory mode (plan 91, 1.8-91), from
 * `exercise.attempt.advisory_requested`. The engine's row is the truth about the attempt;
 * the event only says which one.
 */
export class AdvisoryReviewCommand {
  constructor(
    readonly attemptId: string,
    readonly userId: string,
    readonly templateCode: string,
  ) {}
}
