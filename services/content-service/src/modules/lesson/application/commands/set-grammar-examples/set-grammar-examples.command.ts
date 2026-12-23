export class SetGrammarExamplesCommand {
  constructor(
    public readonly userId: string,
    public readonly lessonId: string,
    /** Course atoms' uuids or catalogue keys, in the author's order. */
    public readonly atomIds: string[],
  ) {}
}
