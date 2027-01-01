export class GetLearnerProfileQuery {
  constructor(
    public readonly userId: string,
    /** The language being learned, `nb`. */
    public readonly language: string,
  ) {}
}
