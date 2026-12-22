export class GetItemTargetsQuery {
  constructor(
    public readonly exerciseId: string,
    /** For the platform's own atoms, which are translated; a course atom has one title. */
    public readonly locale: string = 'en',
  ) {}
}
