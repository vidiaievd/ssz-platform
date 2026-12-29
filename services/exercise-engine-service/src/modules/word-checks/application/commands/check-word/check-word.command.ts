export class CheckWordCommand {
  constructor(
    public readonly userId: string,
    public readonly vocabularyItemId: string,
    /** One word of an expression, from the trainer; null — the whole entry, from the card. */
    public readonly word: string | null,
    /** The learner's take (media id), uploaded for this word. */
    public readonly recordingAssetId: string,
    /** Whether a model explains the weak sounds: the trainer asks for it, a card never does (Р8). */
    public readonly explain: boolean,
    /** The interface language, for a learner whose school sets none. */
    public readonly explanationLanguage: string | null,
  ) {}
}
