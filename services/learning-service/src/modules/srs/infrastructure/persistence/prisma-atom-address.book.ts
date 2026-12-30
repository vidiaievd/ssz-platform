import { Injectable } from '@nestjs/common';
import {
  planAddressChange,
  type GrammarAtomAddressChange,
  type GrammarAtomAliases,
} from '@ssz/contracts';
import type { Prisma } from '../../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type {
  AddressChangeResult,
  IAtomAddressBook,
} from '../../domain/repositories/atom-address-book.interface.js';
import { laterOf } from '../../domain/entities/review-card.entity.js';
import { survivorOf } from '../../domain/services/card-merge.js';

type Tx = Prisma.TransactionClient;

const GRAMMAR_RULE_ATOM = 'grammar_rule_atom';
/** Every learner's card on one atom moves in one transaction. */
const TRANSACTION_TIMEOUT_MS = 60_000;

@Injectable()
export class PrismaAtomAddressBook implements IAtomAddressBook {
  constructor(private readonly prisma: PrismaService) {}

  async aliasesOf(ids: readonly string[]): Promise<GrammarAtomAliases> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.atomAlias.findMany({
      where: { fromId: { in: [...ids] } },
      select: { fromId: true, toId: true },
    });
    return new Map(rows.map((row) => [row.fromId, row.toId]));
  }

  async apply(
    event: { eventId: string; eventType: string },
    change: GrammarAtomAddressChange,
  ): Promise<AddressChangeResult | null> {
    return this.prisma.$transaction(
      async (tx) => {
        // One change at a time across instances: each reads the aliases the previous one wrote.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('grammar-atom-address', 0))`;
        if (await tx.processedEvent.findUnique({ where: { eventId: event.eventId } })) return null;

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

        const result: AddressChangeResult = { moved: 0, merged: 0, restored: 0 };
        if (plan.moveTo !== null) {
          Object.assign(result, await this.moveCards(tx, change.from, plan.moveTo));
          await this.moveFlags(tx, change.from, plan.moveTo);
        }
        if (plan.restoreHidden) result.restored = await this.restoreHidden(tx, change.from);

        await tx.processedEvent.create({ data: event });
        return result;
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
  }

  /**
   * Every learner's card moves to the new id with its schedule. Where the learner has a card there
   * already, one stays on the new id and the other is hidden under the old one (Р7).
   */
  private async moveCards(
    tx: Tx,
    from: string,
    to: string,
  ): Promise<{ moved: number; merged: number }> {
    const live = { contentType: 'GRAMMAR_ATOM' as const, mergedInto: null };
    const onOld = await tx.srsReviewCard.findMany({ where: { ...live, contentId: from } });
    if (onOld.length === 0) return { moved: 0, merged: 0 };
    const onNew = new Map(
      (
        await tx.srsReviewCard.findMany({
          where: { ...live, contentId: to, userId: { in: onOld.map((card) => card.userId) } },
        })
      ).map((card) => [card.userId, card]),
    );

    let merged = 0;
    for (const old of onOld) {
      const there = onNew.get(old.userId);
      if (!there) continue;
      const stays = survivorOf(there, old);
      const hidden = stays === there ? old : there;
      // Both cards are one fact, so the later answer about it holds for the one that stays.
      const lastRecalledAt = laterOf(stays.lastRecalledAt, hidden.lastRecalledAt);
      const lastRecallMissedAt = laterOf(stays.lastRecallMissedAt, hidden.lastRecallMissedAt);
      if (
        lastRecalledAt !== stays.lastRecalledAt ||
        lastRecallMissedAt !== stays.lastRecallMissedAt
      ) {
        await tx.srsReviewCard.update({
          where: { id: stays.id },
          data: { lastRecalledAt, lastRecallMissedAt },
        });
      }
      if (stays === old) {
        // The two swap ids, and the unique key is checked row by row: the hidden one steps aside.
        await tx.srsReviewCard.update({
          where: { id: hidden.id },
          data: { contentId: `merge:${hidden.id}` },
        });
        await tx.srsReviewCard.update({
          where: { id: stays.id },
          data: { contentId: to, track: 'GRAMMAR' },
        });
      }
      await tx.srsReviewCard.update({
        where: { id: hidden.id },
        data: {
          contentId: from,
          state: 'SUSPENDED',
          stateBeforePause: hidden.state,
          mergedInto: stays.id,
        },
      });
      merged += 1;
    }

    // The catalogue holds grammar only (Р12), whatever track the course atom once had.
    const { count } = await tx.srsReviewCard.updateMany({
      where: { ...live, contentId: from },
      data: { contentId: to, track: 'GRAMMAR' },
    });
    return { moved: count, merged };
  }

  /** The same signal of the same day under both ids is one signal: the row already there stays. */
  private async moveFlags(tx: Tx, from: string, to: string): Promise<void> {
    await tx.$executeRaw`
      DELETE FROM atom_flags old
       USING atom_flags kept
       WHERE old.atom_type = ${GRAMMAR_RULE_ATOM} AND old.atom_id = ${from}
         AND kept.atom_type = old.atom_type AND kept.atom_id = ${to}
         AND kept.user_id = old.user_id AND kept.exercise_id = old.exercise_id
         AND kept.source = old.source AND kept.flagged_on = old.flagged_on`;
    await tx.atomFlag.updateMany({
      where: { atomType: GRAMMAR_RULE_ATOM, atomId: from },
      data: { atomId: to },
    });
  }

  /** Only what a merge hid: a card the learner suspended comes back suspended. */
  private restoreHidden(tx: Tx, atomId: string): Promise<number> {
    return tx.$executeRaw`
      UPDATE srs_review_cards
         SET state = COALESCE(state_before_pause, 'review'::srs_card_state),
             state_before_pause = NULL,
             merged_into = NULL,
             updated_at = now()
       WHERE content_type = 'grammar_atom'
         AND content_id = ${atomId}
         AND merged_into IS NOT NULL`;
  }
}
