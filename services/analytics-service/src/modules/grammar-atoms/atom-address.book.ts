import { Injectable } from '@nestjs/common';
import {
  isCatalogAtomKey,
  planAddressChange,
  type GrammarAtomAddressChange,
  type GrammarAtomAliases,
} from '@ssz/contracts';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

type Tx = Prisma.TransactionClient;

const GRAMMAR_RULE_ATOM = 'grammar_rule_atom';
const PROCESSOR_ID = 'grammar-atom-address';
/** Every learner's rows on one atom move in one transaction. */
const TRANSACTION_TIMEOUT_MS = 60_000;

export interface AddressChangeResult {
  evidence: number;
  weakRules: number;
}

/**
 * Where old grammar atom ids lead, and the move of evidence and weak rules when that changes (plan
 * 101, Р5). The rules are `@ssz/contracts`' — learning-service moves the cards by the same ones.
 */
@Injectable()
export class AtomAddressBook {
  constructor(private readonly prisma: PrismaService) {}

  /** The aliases among `ids`; an id without one is absent. */
  async aliasesOf(ids: readonly string[]): Promise<GrammarAtomAliases> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.atomAlias.findMany({
      where: { fromId: { in: [...ids] } },
      select: { fromId: true, toId: true },
    });
    return new Map(rows.map((row) => [row.fromId, row.toId]));
  }

  /** One transaction with the event's mark; null when the event was applied before. */
  async apply(
    event: { eventId: string; eventType: string },
    change: GrammarAtomAddressChange,
  ): Promise<AddressChangeResult | null> {
    return this.prisma.$transaction(
      async (tx) => {
        // One change at a time across instances: each reads the aliases the previous one wrote.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('grammar-atom-address', 0))`;
        const marked = await tx.processedEvent.createMany({
          data: [{ ...event, processorId: PROCESSOR_ID }],
          skipDuplicates: true,
        });
        if (marked.count === 0) return null;

        const [stored, target] = await Promise.all([
          tx.atomAlias.findUnique({ where: { fromId: change.from } }),
          change.to === null ? null : tx.atomAlias.findUnique({ where: { fromId: change.to } }),
        ]);
        const plan = planAddressChange(change, stored, target);

        if (plan.alias) {
          await tx.atomAlias.upsert({
            where: { fromId: change.from },
            create: { fromId: change.from, ...plan.alias },
            update: plan.alias,
          });
          if (plan.repoint) {
            await tx.atomAlias.updateMany({
              where: { toId: change.from },
              data: { toId: plan.alias.toId },
            });
          }
        }
        if (plan.moveTo === null) return { evidence: 0, weakRules: 0 };
        return {
          evidence: await this.moveEvidence(tx, change.from, plan.moveTo),
          weakRules: await this.moveWeakRules(tx, change.from, plan.moveTo),
        };
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
  }

  /**
   * One rating is one observation about one fact: where a rating named both ids, the row already on
   * the new one stays, as `focus` if either was.
   */
  private async moveEvidence(tx: Tx, from: string, to: string): Promise<number> {
    await tx.$executeRaw`
      UPDATE atom_evidence kept
         SET role = 'focus'
        FROM atom_evidence old
       WHERE old.atom_type = ${GRAMMAR_RULE_ATOM} AND old.atom_id = ${from} AND old.role = 'focus'
         AND kept.atom_type = old.atom_type AND kept.atom_id = ${to}
         AND kept.event_id = old.event_id AND kept.role IS DISTINCT FROM 'focus'`;
    await tx.$executeRaw`
      DELETE FROM atom_evidence old
       USING atom_evidence kept
       WHERE old.atom_type = ${GRAMMAR_RULE_ATOM} AND old.atom_id = ${from}
         AND kept.atom_type = old.atom_type AND kept.atom_id = ${to}
         AND kept.event_id = old.event_id`;
    // A replaced key is no course atom; the one behind it is in the column already.
    const courseAtomId = isCatalogAtomKey(from) ? {} : { courseAtomId: from };
    const { count } = await tx.atomEvidence.updateMany({
      where: { atomType: GRAMMAR_RULE_ATOM, atomId: from },
      data: { atomId: to, ...courseAtomId },
    });
    return count;
  }

  /** The same signal of the same day under both ids is one signal, with the latest time of the two. */
  private async moveWeakRules(tx: Tx, from: string, to: string): Promise<number> {
    await tx.$executeRaw`
      UPDATE weak_rules_daily kept
         SET flagged_at = GREATEST(kept.flagged_at, old.flagged_at),
             in_exercise_targets = kept.in_exercise_targets OR old.in_exercise_targets
        FROM weak_rules_daily old
       WHERE old.atom_type = ${GRAMMAR_RULE_ATOM} AND old.atom_id = ${from}
         AND kept.atom_type = old.atom_type AND kept.atom_id = ${to}
         AND kept.day = old.day AND kept.user_id = old.user_id
         AND kept.exercise_id = old.exercise_id AND kept.source = old.source`;
    await tx.$executeRaw`
      DELETE FROM weak_rules_daily old
       USING weak_rules_daily kept
       WHERE old.atom_type = ${GRAMMAR_RULE_ATOM} AND old.atom_id = ${from}
         AND kept.atom_type = old.atom_type AND kept.atom_id = ${to}
         AND kept.day = old.day AND kept.user_id = old.user_id
         AND kept.exercise_id = old.exercise_id AND kept.source = old.source`;
    const { count } = await tx.weakRuleDaily.updateMany({
      where: { atomType: GRAMMAR_RULE_ATOM, atomId: from },
      data: { atomId: to },
    });
    return count;
  }
}
