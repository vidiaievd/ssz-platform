export class GetContainerQuery {
  constructor(
    public readonly containerId: string,
    /** Not read by the handler; `null` for an anonymous caller. */
    public readonly userId: string | null,
  ) {}
}
