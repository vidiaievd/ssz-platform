import { randomUUID } from 'node:crypto';
import {
  CONTENT_EVENT_TYPES,
  EXCHANGES,
  type GrammarAtomAddressChangedEvent,
  type GrammarAtomAddressChangedPayload,
} from '@ssz/contracts';
import type { Prisma } from '../../../../../generated/prisma/client.js';
import { Result } from '../../../../shared/kernel/result.js';
import { GrammarRuleDomainError } from '../../domain/exceptions/grammar-rule-domain.exceptions.js';
import { planCatalogLink, type CatalogLinkChange } from '../../domain/services/catalog-link.js';
import { prismaAtomTrackToDomain } from './mappers/enum-converters.js';

type Tx = Prisma.TransactionClient;

/**
 * Puts `content.grammar_atom.address_changed` in the outbox. Call it inside the transaction that
 * changes the address and after the row is locked: `changedAt` orders the events downstream.
 */
export async function announceAddressChange(
  tx: Tx,
  change: Omit<GrammarAtomAddressChangedPayload, 'changedAt'>,
): Promise<void> {
  const now = new Date();
  const event: GrammarAtomAddressChangedEvent = {
    eventId: randomUUID(),
    eventType: CONTENT_EVENT_TYPES.GRAMMAR_ATOM_ADDRESS_CHANGED,
    eventVersion: '1.0',
    occurredAt: now.toISOString(),
    source: 'content-service',
    payload: { ...change, changedAt: now.toISOString() },
  };
  await tx.outbox.create({
    data: {
      eventId: event.eventId,
      eventType: event.eventType,
      exchange: EXCHANGES.CONTENT,
      routingKey: event.eventType,
      payload: JSON.stringify(event),
      occurredAt: now,
    },
  });
}

export interface CatalogLinkInput {
  courseAtomId: string;
  /** Null takes the link off. */
  catalogAtomId: string | null;
  /** When given, an atom of another rule is not found. */
  ruleId?: string;
}

/**
 * The only place that writes `grammar_rule_atoms.catalog_atom_id` — the command and the seeds alike
 * (plan 101, step 10). A link written past it leaves the learners' memory on the old address.
 *
 * Both rows are locked before they are read: two links of one atom are ordered by `changedAt`, and
 * the catalogue atom cannot be replaced between the check and the write.
 */
export async function writeCatalogLink(
  tx: Tx,
  input: CatalogLinkInput,
): Promise<Result<CatalogLinkChange, GrammarRuleDomainError>> {
  await tx.$queryRaw`SELECT 1 FROM grammar_rule_atoms WHERE id = ${input.courseAtomId}::uuid FOR UPDATE`;
  const atom = await tx.grammarRuleAtom.findUnique({
    where: { id: input.courseAtomId },
    select: {
      grammarRuleId: true,
      track: true,
      deletedAt: true,
      grammarRule: { select: { targetLanguage: true, deletedAt: true } },
      catalogAtom: { select: { id: true, replacedById: true } },
    },
  });
  if (
    !atom ||
    atom.deletedAt !== null ||
    atom.grammarRule.deletedAt !== null ||
    (input.ruleId !== undefined && atom.grammarRuleId !== input.ruleId)
  ) {
    return Result.fail(GrammarRuleDomainError.ATOM_NOT_FOUND);
  }

  let next: { id: string; replacedById: string | null } | null = null;
  if (input.catalogAtomId !== null) {
    await tx.$queryRaw`SELECT 1 FROM grammar_catalog_atoms WHERE id = ${input.catalogAtomId} FOR SHARE`;
    next = await tx.grammarCatalogAtom.findUnique({
      where: { id: input.catalogAtomId },
      select: { id: true, replacedById: true },
    });
    if (!next) return Result.fail(GrammarRuleDomainError.CATALOG_ATOM_NOT_FOUND);
  }

  const plan = planCatalogLink(
    {
      track: prismaAtomTrackToDomain(atom.track),
      ruleLanguage: atom.grammarRule.targetLanguage,
      current: atom.catalogAtom,
    },
    next,
  );
  if (plan.isFail || !plan.value.write) return plan;

  await tx.grammarRuleAtom.update({
    where: { id: input.courseAtomId },
    data: { catalogAtomId: input.catalogAtomId },
  });
  if (plan.value.event) {
    await announceAddressChange(tx, { from: input.courseAtomId, ...plan.value.event });
  }
  return plan;
}
