/**
 * A learner's live answer to hear and review (plan 104, К3), from `exercise.attempt.advisory_requested`.
 * The engine's row is the truth about the attempt; the event only says which one.
 */
export class SpeechReviewCommand {
  constructor(readonly attemptId: string) {}
}
