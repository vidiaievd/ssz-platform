import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { SetCatalogLinkCommand } from './set-catalog-link.command.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { GrammarRuleDomainError } from '../../../domain/exceptions/grammar-rule-domain.exceptions.js';
import { GRAMMAR_RULE_ATOM_REPOSITORY } from '../../../domain/repositories/grammar-rule-atom.repository.interface.js';
import type { IGrammarRuleAtomRepository } from '../../../domain/repositories/grammar-rule-atom.repository.interface.js';

/**
 * Says which fact of the platform catalogue a course atom is, or takes that back (plan 101, step
 * 10). New answers go to the new address from here on; what is already kept moves only on the first
 * link (Р6). The rules live in `planCatalogLink`, the locking and the event in the repository.
 */
@CommandHandler(SetCatalogLinkCommand)
export class SetCatalogLinkHandler implements ICommandHandler<
  SetCatalogLinkCommand,
  Result<void, GrammarRuleDomainError>
> {
  constructor(
    @Inject(GRAMMAR_RULE_ATOM_REPOSITORY)
    private readonly atomRepo: IGrammarRuleAtomRepository,
  ) {}

  execute(command: SetCatalogLinkCommand): Promise<Result<void, GrammarRuleDomainError>> {
    return this.atomRepo.setCatalogLink(command.ruleId, command.atomId, command.catalogAtomId);
  }
}
