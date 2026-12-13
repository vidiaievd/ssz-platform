export class GetSessionWordReferenceQuery {
  constructor(
    public readonly attemptId: string,
    public readonly userId: string,
    /** A word of the session, as the step names it. */
    public readonly word: string,
  ) {}
}
