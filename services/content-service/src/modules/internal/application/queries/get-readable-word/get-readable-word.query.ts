/** A dictionary word as one learner may read it, by its id alone (plan 106, К3). */
export class GetReadableWordQuery {
  constructor(
    readonly itemId: string,
    readonly userId: string,
  ) {}
}
