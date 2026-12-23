import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { SetGrammarExamplesCommand } from './set-grammar-examples.command.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { normaliseCatalogLocale } from '../../../../../shared/grammar-atoms/catalog-text.js';
import { LessonDomainError } from '../../../domain/exceptions/lesson-domain.exceptions.js';
import { LESSON_REPOSITORY } from '../../../domain/repositories/lesson.repository.interface.js';
import type { ILessonRepository } from '../../../domain/repositories/lesson.repository.interface.js';
import { LESSON_GRAMMAR_EXAMPLE_REPOSITORY } from '../../../domain/repositories/lesson-grammar-example.repository.interface.js';
import type { ILessonGrammarExampleRepository } from '../../../domain/repositories/lesson-grammar-example.repository.interface.js';

/** A B1 text holds dozens of rules; a list of them all would say nothing (plan 101, Р14). */
export const MAX_GRAMMAR_EXAMPLES = 3;

/**
 * Replaces the grammar a text is there to show. The author's note for the learner and nothing
 * more: it introduces no rule and moves nobody's knowledge.
 */
@CommandHandler(SetGrammarExamplesCommand)
export class SetGrammarExamplesHandler implements ICommandHandler<
  SetGrammarExamplesCommand,
  Result<void, LessonDomainError>
> {
  constructor(
    @Inject(LESSON_REPOSITORY)
    private readonly lessonRepo: ILessonRepository,
    @Inject(LESSON_GRAMMAR_EXAMPLE_REPOSITORY)
    private readonly exampleRepo: ILessonGrammarExampleRepository,
  ) {}

  async execute(command: SetGrammarExamplesCommand): Promise<Result<void, LessonDomainError>> {
    const lesson = await this.lessonRepo.findById(command.lessonId);
    if (!lesson || lesson.deletedAt !== null) {
      return Result.fail(LessonDomainError.LESSON_NOT_FOUND);
    }
    if (command.atomIds.length > MAX_GRAMMAR_EXAMPLES) {
      return Result.fail(LessonDomainError.TOO_MANY_GRAMMAR_EXAMPLES);
    }

    const known = await this.exampleRepo.resolveAtoms(command.atomIds);
    const language = normaliseCatalogLocale(lesson.targetLanguage);
    const facts = new Set<string>();
    const stored: string[] = [];
    for (const writtenId of command.atomIds) {
      const atom = known.get(writtenId);
      if (!atom) return Result.fail(LessonDomainError.GRAMMAR_ATOM_NOT_FOUND);
      if (normaliseCatalogLocale(atom.language) !== language) {
        return Result.fail(LessonDomainError.GRAMMAR_ATOM_OF_ANOTHER_LANGUAGE);
      }
      const fact = atom.catalogAtomId ?? atom.atomId;
      if (facts.has(fact)) return Result.fail(LessonDomainError.DUPLICATE_GRAMMAR_EXAMPLE);
      facts.add(fact);
      stored.push(atom.atomId);
    }

    await this.exampleRepo.replace(command.lessonId, stored, command.userId);
    return Result.ok();
  }
}
