import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { GetGrammarExamplesQuery } from './get-grammar-examples.query.js';
import { LESSON_GRAMMAR_EXAMPLE_REPOSITORY } from '../../../domain/repositories/lesson-grammar-example.repository.interface.js';
import type {
  GrammarExampleView,
  ILessonGrammarExampleRepository,
} from '../../../domain/repositories/lesson-grammar-example.repository.interface.js';

@QueryHandler(GetGrammarExamplesQuery)
export class GetGrammarExamplesHandler implements IQueryHandler<
  GetGrammarExamplesQuery,
  GrammarExampleView[]
> {
  constructor(
    @Inject(LESSON_GRAMMAR_EXAMPLE_REPOSITORY)
    private readonly exampleRepo: ILessonGrammarExampleRepository,
  ) {}

  execute(query: GetGrammarExamplesQuery): Promise<GrammarExampleView[]> {
    return this.exampleRepo.describe(query.lessonId, query.locale);
  }
}
