export class GetSpeechTasksQuery {
  constructor(
    /** The language whose phrases are shown, as a primary subtag (`nb`). */
    public readonly language: string,
    /** The interface locale as the client sends it (`uk`, `nb-NO`); normalised by the handler. */
    public readonly locale: string,
    /** Adds this school's own tasks; the caller has already been checked to belong to it. */
    public readonly schoolId: string | null = null,
  ) {}
}
