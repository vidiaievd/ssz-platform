export class GetTrainerReferenceQuery {
  constructor(
    readonly attemptId: string,
    readonly userId: string,
    readonly itemId: string,
    readonly word: string,
  ) {}
}
