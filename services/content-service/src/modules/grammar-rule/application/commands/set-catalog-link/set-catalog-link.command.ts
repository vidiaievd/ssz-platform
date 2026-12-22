export class SetCatalogLinkCommand {
  constructor(
    public readonly ruleId: string,
    public readonly atomId: string,
    /** Null takes the link off. */
    public readonly catalogAtomId: string | null,
  ) {}
}
