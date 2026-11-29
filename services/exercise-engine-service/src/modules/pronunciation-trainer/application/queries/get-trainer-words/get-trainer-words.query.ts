export class GetTrainerWordsQuery {
  constructor(
    readonly attemptId: string,
    readonly userId: string,
  ) {}
}
