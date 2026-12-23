import { Inject, NotFoundException } from '@nestjs/common';
import { QueryBus, QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { isCatalogAtomKey } from '@ssz/contracts';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { CACHE_SERVICE, type ICacheService } from '../../../../../shared/application/ports/cache.port.js';
import type { Result } from '../../../../../shared/kernel/result.js';
import { GetAtomCoverageQuery } from '../../../../container/application/queries/get-atom-coverage/get-atom-coverage.query.js';
import type {
  AtomCoverageEntry,
  AtomCoverageResult,
} from '../../../../container/application/queries/get-atom-coverage/get-atom-coverage.handler.js';
import type { ContainerDomainError } from '../../../../container/domain/exceptions/container-domain.exceptions.js';
import { AtomType } from '../../../../exercise/domain/value-objects/atom-type.vo.js';
import { publicAddress } from '../../../../../shared/grammar-atoms/atom-address.js';
import {
  catalogLocales,
  normaliseCatalogLocale,
  pickCatalogText,
} from '../../../../../shared/grammar-atoms/catalog-text.js';
import { pickVariant, trimText } from '../assist-material/assist-material.projection.js';
import { GetGrammarAtomCatalogQuery } from './grammar-atom-catalog.query.js';

export interface GrammarAtomCatalogEntry {
  /** The address answers are kept under: a linked atom's catalogue key, else its own uuid. */
  atomId: string;
  /** Null for a catalogue atom the course practises without a rule of its own. */
  ruleId: string | null;
  /**
   * The rule's explanation title in the asked language, else the rule's own title; without a rule,
   * the catalogue topic.
   */
  ruleTitle: string;
  /**
   * The catalogue's name of a linked atom in the asked language; else as the author wrote it — course
   * atoms carry no translations, usually the target language.
   */
  title: string;
  /** One line of the author's note, or null. Not translated either. */
  description: string | null;
}

export interface GrammarAtomCatalog {
  courseId: string;
  language: string;
  atoms: GrammarAtomCatalogEntry[];
}

interface CatalogName {
  title: string | null;
  summary: string | null;
  topic: string | null;
}

/** One line in a prompt line-up — the model needs a hint, not the note. */
const DESCRIPTION_CHARS = 160;

/**
 * Ten minutes. Nothing invalidates it on publish: a rule cut into atoms a few minutes ago
 * not yet being something a model can point at costs nothing, and the catalogue is read
 * once per reviewed piece of work.
 */
const CATALOG_TTL_SECONDS = 10 * 60;

const cacheKey = (courseId: string, language: string) =>
  `content:grammar-atom-catalog:${courseId}:${language}`;

/** How plainly the course presents the atom: teaches it, only drills or shows its rule, neither. */
function introduction(row: AtomCoverageEntry | undefined): number {
  if (row === undefined) return 0;
  if (row.introducedBy.length > 0) return 2;
  return row.occursIn.length > 0 ? 1 : 0;
}

/**
 * Every grammar atom of a course's published version — introduced or only practised —
 * with what a model needs to name it: plan 85, step 2.
 *
 * The course as a whole, not the learner: which of these a learner has reached is
 * learning-service's answer (step 1), and ai-service intersects the two. Cached per
 * course and language for that reason — one catalogue serves every learner.
 *
 * Built from the atom coverage report rather than from the rule leaves, so that it names
 * every atom learning-service can call reached, and the ones the course drills or shows without
 * teaching.
 */
@QueryHandler(GetGrammarAtomCatalogQuery)
export class GetGrammarAtomCatalogHandler implements IQueryHandler<GetGrammarAtomCatalogQuery, GrammarAtomCatalog> {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
    @Inject(CACHE_SERVICE) private readonly cache: ICacheService,
  ) {}

  async execute(query: GetGrammarAtomCatalogQuery): Promise<GrammarAtomCatalog> {
    const key = cacheKey(query.courseId, query.language);
    const cached = await this.cache.get<GrammarAtomCatalog>(key);
    if (cached !== null) return cached;

    const coverage = await this.queryBus.execute<
      GetAtomCoverageQuery,
      Result<AtomCoverageResult, ContainerDomainError>
    >(new GetAtomCoverageQuery(query.courseId, 'published'));
    if (coverage.isFail) throw new NotFoundException(`Course ${query.courseId} not found`);

    const grammar = coverage.value.atoms.filter(
      (atom) => atom.atomType === AtomType.GRAMMAR_RULE_ATOM,
    );
    const rows = new Map(
      grammar.filter((atom) => atom.parentId !== null).map((atom) => [atom.atomId, atom]),
    );
    // A row without a rule is a catalogue atom an exercise names directly while no rule of the course
    // is linked to it: a learner who answered it has its card, so the model may point at it too.
    const direct = grammar.flatMap((atom) =>
      atom.parentId === null && atom.catalogAtomId !== null ? [atom.catalogAtomId] : [],
    );

    const catalog: GrammarAtomCatalog = {
      courseId: query.courseId,
      language: query.language,
      atoms:
        rows.size === 0 && direct.length === 0
          ? []
          : await this.entries(rows, direct, query.language),
    };
    await this.cache.set(key, catalog, CATALOG_TTL_SECONDS);
    return catalog;
  }

  private async entries(
    rows: ReadonlyMap<string, AtomCoverageEntry>,
    direct: readonly string[],
    language: string,
  ): Promise<GrammarAtomCatalogEntry[]> {
    const atoms = rows.size === 0 ? [] : await this.prisma.grammarRuleAtom.findMany({
      where: { id: { in: [...rows.keys()] }, deletedAt: null },
      orderBy: [{ grammarRuleId: 'asc' }, { position: 'asc' }],
      select: {
        id: true,
        grammarRuleId: true,
        title: true,
        description: true,
        grammarRule: {
          select: {
            title: true,
            explanations: {
              where: { status: 'PUBLISHED', deletedAt: null },
              select: { explanationLanguage: true, minLevel: true, displayTitle: true },
            },
          },
        },
      },
    });

    // Two rules may be cut into the same fact; the model is shown it once, under the rule the course
    // teaches it by (plan 101, step 12).
    const chosen = new Map<string, (typeof atoms)[number]>();
    for (const atom of atoms) {
      const { atomId } = publicAddress(atom.id, rows.get(atom.id)?.catalogAtomId ?? null);
      const kept = chosen.get(atomId);
      if (!kept || introduction(rows.get(atom.id)) > introduction(rows.get(kept.id))) {
        chosen.set(atomId, atom);
      }
    }

    const locale = normaliseCatalogLocale(language);
    const names = await this.catalogNames(
      [...direct, ...[...chosen.keys()].filter(isCatalogAtomKey)],
      locale,
    );

    const entries: GrammarAtomCatalogEntry[] = [...chosen].map(([atomId, atom]) => {
      const explanation = pickVariant(
        atom.grammarRule.explanations.map((e) => ({ ...e, minLevel: String(e.minLevel) })),
        language,
      );
      const note = atom.description?.split('\n')[0]?.trim();
      return {
        atomId,
        ruleId: atom.grammarRuleId,
        ruleTitle: explanation?.displayTitle || atom.grammarRule.title,
        title: names.get(atomId)?.title ?? atom.title,
        description: note ? trimText(note, DESCRIPTION_CHARS).text : null,
      };
    });

    for (const atomId of new Set(direct)) {
      const named = names.get(atomId);
      if (chosen.has(atomId) || !named?.title || !named.topic) continue;
      entries.push({
        atomId,
        ruleId: null,
        ruleTitle: named.topic,
        title: named.title,
        description: named.summary ? trimText(named.summary, DESCRIPTION_CHARS).text : null,
      });
    }
    return entries;
  }

  private async catalogNames(keys: readonly string[], locale: string) {
    if (keys.length === 0) return new Map<string, CatalogName>();
    const where = { locale: { in: catalogLocales(locale) } };
    const atoms = await this.prisma.grammarCatalogAtom.findMany({
      where: { id: { in: [...keys] } },
      select: {
        id: true,
        texts: { where, select: { locale: true, title: true, summary: true } },
        topic: { select: { texts: { where, select: { locale: true, title: true } } } },
      },
    });
    return new Map<string, CatalogName>(
      atoms.map((atom) => {
        const text = pickCatalogText(atom.texts, locale);
        return [
          atom.id,
          {
            title: text?.title ?? null,
            summary: text?.summary ?? null,
            topic: pickCatalogText(atom.topic.texts, locale)?.title ?? null,
          },
        ];
      }),
    );
  }
}
