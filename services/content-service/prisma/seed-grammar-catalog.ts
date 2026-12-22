/**
 * Idempotent seed of the grammar atom catalogue (plan 101, step 8).
 * Run: npx tsx prisma/seed-grammar-catalog.ts
 *
 * It owns the catalogue rows and every text: no screen edits them, so prisma/data/grammar-atoms is
 * the source and a rerun overwrites the rows. It never deletes — a key that left the data, or any
 * other fault, fails the run before the first write. A new `replacedBy` is written together with
 * its `content.grammar_atom.address_changed` event (reason `replaced`, Р9) in one transaction:
 * nothing else would send it.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import {
  CONTENT_EVENT_TYPES,
  EXCHANGES,
  type GrammarAtomAddressChangedEvent,
} from '@ssz/contracts';
import { PrismaClient } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { NB_GRAMMAR_CATALOG } from './data/grammar-atoms/nb.js';
import { planGrammarCatalog } from './grammar-catalog-plan.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: `${process.env.DATABASE_URL}` }),
});

function replacedEvent(from: string, to: string): GrammarAtomAddressChangedEvent {
  const now = new Date().toISOString();
  return {
    eventId: randomUUID(),
    eventType: CONTENT_EVENT_TYPES.GRAMMAR_ATOM_ADDRESS_CHANGED,
    eventVersion: '1.0',
    occurredAt: now,
    source: 'content-service',
    payload: { from, to, reason: 'replaced', changedAt: now },
  };
}

async function main() {
  const [storedTopics, storedAtoms] = await Promise.all([
    prisma.grammarCatalogTopic.findMany({ select: { id: true } }),
    prisma.grammarCatalogAtom.findMany({ select: { id: true, replacedById: true } }),
  ]);
  const plan = planGrammarCatalog([NB_GRAMMAR_CATALOG], {
    topicIds: storedTopics.map((t) => t.id),
    atoms: storedAtoms,
  });

  await prisma.$transaction(
    async (tx) => {
      for (const { id, titles, ...row } of plan.topics) {
        await tx.grammarCatalogTopic.upsert({
          where: { id },
          create: { id, ...row },
          update: row,
        });
        for (const [locale, title] of Object.entries(titles)) {
          await tx.grammarCatalogTopicText.upsert({
            where: { topicId_locale: { topicId: id, locale } },
            create: { topicId: id, locale, title },
            update: { title },
          });
        }
      }

      // Replacements come after every atom exists: the successor may be further down the file.
      for (const { id, texts, replacedById: _replacedById, ...row } of plan.atoms) {
        await tx.grammarCatalogAtom.upsert({
          where: { id },
          create: { id, ...row },
          update: row,
        });
        for (const [locale, text] of Object.entries(texts)) {
          await tx.grammarCatalogText.upsert({
            where: { atomId_locale: { atomId: id, locale } },
            create: { atomId: id, locale, ...text },
            update: text,
          });
        }
      }

      for (const { from, to } of plan.replacements) {
        await tx.grammarCatalogAtom.update({ where: { id: from }, data: { replacedById: to } });
        const event = replacedEvent(from, to);
        await tx.outbox.create({
          data: {
            eventId: event.eventId,
            eventType: event.eventType,
            exchange: EXCHANGES.CONTENT,
            routingKey: event.eventType,
            payload: JSON.stringify(event),
            occurredAt: new Date(event.occurredAt),
          },
        });
      }
    },
    { timeout: 120_000 },
  );

  console.log(
    `Grammar catalogue: ${plan.topics.length} topics, ${plan.atoms.length} atoms upserted; ` +
      `${plan.replacements.length} replacements announced.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
