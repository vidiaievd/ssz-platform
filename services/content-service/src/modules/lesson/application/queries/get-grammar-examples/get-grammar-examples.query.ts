/** The grammar a lesson's text is there to show, with names in `locale` for catalogue atoms. */
export class GetGrammarExamplesQuery {
  constructor(
    public readonly lessonId: string,
    public readonly locale: string,
  ) {}
}
