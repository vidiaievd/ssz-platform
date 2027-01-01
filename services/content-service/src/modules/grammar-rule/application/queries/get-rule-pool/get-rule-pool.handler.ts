import { QueryHandler, IQueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { loadAtomAddresses } from '../../../../../shared/grammar-atoms/load-atom-addresses.js';
import { GetRulePoolQuery } from './get-rule-pool.query.js';

export interface RulePoolAtom {
  /** The address the atom goes out under: its catalogue key, else its own uuid. */
  atomId: string;
  /** Whether an exercise of the rule's pool addresses it; nothing here can rate one that is not. */
  inPool: boolean;
}

export interface RulePool {
  exerciseIds: string[];
  atoms: RulePoolAtom[];
}

/**
 * What learning-service derives a rule's mastery from (plan 21 §2.2; plan 91, 1.8-211): the rule's
 * living atoms, whose cards are the learner's memory of it, and the exercises of its pool.
 */
@QueryHandler(GetRulePoolQuery)
export class GetRulePoolHandler implements IQueryHandler<GetRulePoolQuery, RulePool> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetRulePoolQuery): Promise<RulePool> {
    const [pool, ruleAtoms] = await Promise.all([
      this.prisma.grammarRuleExercisePool.findMany({
        where: { grammarRuleId: query.ruleId, exercise: { deletedAt: null } },
        select: { exerciseId: true },
      }),
      this.prisma.grammarRuleAtom.findMany({
        where: { grammarRuleId: query.ruleId, deletedAt: null },
        orderBy: { position: 'asc' },
        select: { id: true },
      }),
    ]);
    const exerciseIds = pool.map((row) => row.exerciseId);
    if (ruleAtoms.length === 0) return { exerciseIds, atoms: [] };

    const targets =
      exerciseIds.length === 0
        ? []
        : await this.prisma.exerciseItemTarget.findMany({
            where: { exerciseId: { in: exerciseIds }, atomType: 'GRAMMAR_RULE_ATOM' },
            select: { atomId: true },
            distinct: ['atomId'],
          });

    // Both sides are brought to the public address: an exercise may name the catalogue key, or a
    // course atom of another rule linked to the same one.
    const written = [...ruleAtoms.map((atom) => atom.id), ...targets.map((t) => t.atomId)];
    const addresses = await loadAtomAddresses(this.prisma, written);
    const asked = new Set(targets.map((target) => addresses.of(target.atomId).atomId));
    const atomIds = [...new Set(ruleAtoms.map((atom) => addresses.of(atom.id).atomId))];
    return { exerciseIds, atoms: atomIds.map((atomId) => ({ atomId, inPool: asked.has(atomId) })) };
  }
}
