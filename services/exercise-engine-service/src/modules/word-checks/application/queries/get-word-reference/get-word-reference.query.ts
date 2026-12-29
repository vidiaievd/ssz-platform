export class GetWordReferenceQuery {
  constructor(
    public readonly userId: string,
    public readonly vocabularyItemId: string,
    /** One word of an expression; null — the entry itself, when it is one word. */
    public readonly word: string | null,
  ) {}
}
