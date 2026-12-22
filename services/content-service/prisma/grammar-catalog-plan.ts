// What a run of seed-grammar-catalog.ts has to do, worked out before anything is written (plan 101,
// step 8). Pure, so the refusals are tested without a database.

import { isCatalogAtomKey } from '@ssz/contracts';
import {
  GRAMMAR_CATALOG_LOCALES,
  grammarCatalogKey,
  type GrammarCatalogAtomText,
  type GrammarCatalogCategory,
  type GrammarCatalogLevel,
  type GrammarCatalogLocale,
  type GrammarCatalogSeed,
} from './data/grammar-atoms/types.js';

export interface PlannedTopic {
  id: string;
  language: string;
  category: GrammarCatalogCategory;
  position: number;
  titles: Record<GrammarCatalogLocale, string>;
}

export interface PlannedAtom {
  id: string;
  topicId: string;
  level: GrammarCatalogLevel;
  position: number;
  replacedById: string | null;
  texts: Record<GrammarCatalogLocale, GrammarCatalogAtomText>;
}

export interface GrammarCatalogPlan {
  topics: PlannedTopic[];
  atoms: PlannedAtom[];
  /** Replacements the database does not know yet — each owes one `replaced` event. */
  replacements: { from: string; to: string }[];
}

export interface StoredCatalog {
  topicIds: readonly string[];
  atoms: readonly { id: string; replacedById: string | null }[];
}

const TOPIC_ID = /^[a-z]{2,3}:[a-z0-9-]+$/;

/**
 * Throws with every fault at once: a malformed or repeated key, a missing text, a bad replacement,
 * a key the database has and the data no longer does (keys are retired, never removed), and a
 * replacement taken back (nothing downstream can undo a moved memory, Р6).
 */
export function planGrammarCatalog(
  catalogs: readonly GrammarCatalogSeed[],
  stored: StoredCatalog,
): GrammarCatalogPlan {
  const faults: string[] = [];
  const topics: PlannedTopic[] = [];
  const atoms: PlannedAtom[] = [];
  const topicIds = new Set<string>();
  const byId = new Map<string, PlannedAtom>();

  for (const catalog of catalogs) {
    catalog.topics.forEach((topic, topicIndex) => {
      const topicId = `${catalog.language}:${topic.slug}`;
      if (!TOPIC_ID.test(topicId)) faults.push(`${topicId}: malformed topic id`);
      if (topicIds.has(topicId)) faults.push(`${topicId}: repeated topic`);
      topicIds.add(topicId);
      for (const locale of GRAMMAR_CATALOG_LOCALES) {
        if (!topic.titles[locale]?.trim()) faults.push(`${topicId}: no ${locale} title`);
      }
      topics.push({
        id: topicId,
        language: catalog.language,
        category: topic.category,
        position: topicIndex + 1,
        titles: topic.titles,
      });

      topic.atoms.forEach((atom, atomIndex) => {
        const id = grammarCatalogKey(catalog.language, topic.slug, atom.slug);
        if (!isCatalogAtomKey(id)) faults.push(`${String(id)}: malformed key`);
        if (byId.has(id)) faults.push(`${id}: repeated key`);
        for (const locale of GRAMMAR_CATALOG_LOCALES) {
          const text = atom.texts[locale];
          if (!text?.title.trim() || !text.summary.trim()) faults.push(`${id}: no ${locale} text`);
        }
        const planned: PlannedAtom = {
          id,
          topicId,
          level: atom.level,
          position: atomIndex + 1,
          replacedById: atom.replacedBy ?? null,
          texts: atom.texts,
        };
        byId.set(id, planned);
        atoms.push(planned);
      });
    });
  }

  for (const atom of atoms) {
    if (atom.replacedById === null) continue;
    const target = byId.get(atom.replacedById);
    if (!target) faults.push(`${atom.id}: replaced by unknown ${atom.replacedById}`);
    else if (target.replacedById !== null) {
      faults.push(`${atom.id}: ${target.id} is replaced too — point at the live atom`);
    } else if (target.id.split(':')[0] !== atom.id.split(':')[0]) {
      faults.push(`${atom.id}: replaced by an atom of another language`);
    }
  }

  for (const topicId of stored.topicIds) {
    if (!topicIds.has(topicId)) faults.push(`${topicId}: in the database, not in the data`);
  }

  const replacements: GrammarCatalogPlan['replacements'] = [];
  const storedById = new Map(stored.atoms.map((a) => [a.id, a.replacedById]));
  for (const [id, replacedById] of storedById) {
    const planned = byId.get(id);
    if (!planned) faults.push(`${id}: in the database, not in the data`);
    else if (replacedById !== null && planned.replacedById === null) {
      faults.push(`${id}: its replacement cannot be taken back`);
    }
  }
  for (const atom of atoms) {
    if (atom.replacedById !== null && storedById.get(atom.id) !== atom.replacedById) {
      replacements.push({ from: atom.id, to: atom.replacedById });
    }
  }

  if (faults.length > 0) throw new Error(`Grammar catalogue refused:\n${faults.join('\n')}`);
  return { topics, atoms, replacements };
}
