export class GetGrammarCatalogQuery {
  constructor(
    /** The language whose grammar is listed, as a primary subtag (`nb`). */
    public readonly language: string,
    /** The interface locale as the client sends it (`uk`, `nb-NO`); normalised by the handler. */
    public readonly locale: string,
  ) {}
}
