import { isCatalogAtomKey } from '@ssz/contracts';
import { isUUID } from 'class-validator';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { MODALITIES } from '@ssz/shared-kernel/skills';
import type { Modality } from '@ssz/shared-kernel/skills';
import { derivedTargetRows, withDerived } from '../../../../../shared/targets/derived-targets.js';
import { AtomAddresses } from '../../../../../shared/grammar-atoms/atom-address.js';
import { loadAtomAddresses } from '../../../../../shared/grammar-atoms/load-atom-addresses.js';
import { catalogLocales, pickCatalogText } from '../../../../../shared/grammar-atoms/catalog-text.js';
import { GetAtomCoverageQuery } from './get-atom-coverage.query.js';
import type { AtomCoverageVersionScope } from './get-atom-coverage.query.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { PrismaService } from '../../../../../infrastructure/database/prisma.service.js';
import { ContainerDomainError } from '../../../domain/exceptions/container-domain.exceptions.js';
import { EXERCISE_AXES } from '../../../../../shared/skills/domain/exercise-axes.port.js';
import type { IExerciseAxes } from '../../../../../shared/skills/domain/exercise-axes.port.js';
import { AtomType, TargetRole } from '../../../../exercise/domain/value-objects/atom-type.vo.js';
import { AtomTrack } from '../../../../grammar-rule/domain/value-objects/atom-track.vo.js';

/**
 * Where the scope says it teaches this fact.
 *
 * A rule is taught where it is explained: `placed` — the rule itself stands in the scope — or an
 * author's `relation` (plan 101, Р14). A word is taught by the text that marks it: `glossary`,
 * `text_span`.
 */
export type AtomIntroductionSource = 'placed' | 'relation' | 'glossary' | 'text_span';

/**
 * Where the scope only touches a rule without teaching it: marked in a text, named among the
 * grammar a text shows, or drilled by an exercise attached to it. A field of its own and not a
 * value of `introducedBy`, because learning-service reads any introduction as "reached".
 */
export type AtomOccurrence = 'text_span' | 'text_example' | 'exercise_pool';

/** One count per modality, every key present — a zero here is the report's main product. */
export type ModalityTally = Record<Modality, number>;

export interface AtomCoverageEntry {
  atomType: string;
  /**
   * The course's own atom: the author's report is about the atoms their rules are cut into. Only a
   * catalogue atom no rule of this scope is linked to stands here under its key (plan 101).
   */
  atomId: string;
  /** The living catalogue atom it is linked to — the address the learner's answers go to. */
  catalogAtomId: string | null;
  title: string;
  track: string;
  /** The rule a grammar atom belongs to. Null for a word, which belongs to no rule. */
  parentId: string | null;
  parentTitle: string | null;
  /**
   * Empty for an atom this scope only practises. Such an atom is not a gap in the scope —
   * it is revision of something introduced elsewhere — and it is excluded from every
   * "untested" count below for exactly that reason.
   */
  introducedBy: AtomIntroductionSource[];
  /** Always empty for a word, whose every mention in a text introduces it. */
  occursIn: AtomOccurrence[];
  /** Exercises of this scope naming the atom, in either role. */
  exercises: number;
  /** Items naming it as what they test. The number that decides `untested`. */
  focusItems: number;
  /** Items that merely required it — the word inside a gap testing an ending. */
  contextItems: number;
  /**
   * Focus items by the modality of the exercise they sit in. Context is left out on
   * purpose: an item the learner was not examined on says nothing about how they know it.
   */
  byModality: ModalityTally;
}

export type AtomIssueCode =
  /** Introduced here and no item of this scope tests it. */
  | 'atom_untested'
  /** Named by items, never as what they test. Required, never examined. */
  | 'atom_context_only'
  /** Tested, but every item that tests it is the same modality. */
  | 'atom_single_modality'
  /** Tested only by exercises whose modality nothing has judged — the report cannot say. */
  | 'atom_unknown_modality'
  /** A rule this scope introduces, drills or marks in a text that nobody has cut into atoms. */
  | 'rule_without_atoms'
  /** Not one item in the whole scope asks the learner to produce language. */
  | 'scope_no_production'
  /** Exercises here carry no targets at all — the findings above are mostly ignorance. */
  | 'scope_unaddressed_exercises';

export interface AtomCoverageIssue {
  code: AtomIssueCode;
  severity: 'warning' | 'note';
  atomType?: string;
  atomId?: string;
  title?: string;
  ruleId?: string;
  modality?: Modality;
  count?: number;
  total?: number;
}

export interface AtomCoverageSummary {
  /** Atoms this scope introduces, whether or not anything tests them. */
  introduced: number;
  introducedByTrack: Record<string, number>;
  /** Of those, the ones some item of this scope tests. */
  tested: number;
  untested: number;
  contextOnly: number;
  singleModality: number;
  /** Atoms practised here but introduced somewhere else. Not counted as gaps. */
  practisedElsewhere: number;
  /** Focus items across the scope, by modality. Zeroes included and load-bearing. */
  byModality: ModalityTally;
  exercises: number;
  /**
   * Exercises carrying at least one target. Printed beside every finding above because
   * it is what makes them readable: six untested words out of twenty-four means one thing
   * when every exercise is addressed and nothing at all when three of forty are.
   */
  exercisesAddressed: number;
}

export interface AtomCoverageScope {
  containerId: string;
  title: string;
  summary: AtomCoverageSummary;
  issues: AtomCoverageIssue[];
}

export interface AtomCoverageResult {
  containerId: string;
  containerType: string;
  title: string;
  version: AtomCoverageVersionScope;
  /** False when there is no such version — not a container that teaches nothing. */
  available: boolean;
  summary: AtomCoverageSummary;
  issues: AtomCoverageIssue[];
  /** Every atom of the scope, introduced or merely practised, ordered worst first. */
  atoms: AtomCoverageEntry[];
  /** Rules with nothing cut, named rather than silently contributing no atoms. */
  rulesWithoutAtoms: Array<{ ruleId: string; title: string }>;
  /** Direct children, summarised. Their atom lists come from asking about them. */
  units: AtomCoverageScope[];
}

/** What a walk of one scope reaches. */
interface Composition {
  containerIds: Set<string>;
  lessonIds: Set<string>;
  exerciseIds: Set<string>;
  ruleIds: Set<string>;
}

const EMPTY_TALLY = (): ModalityTally =>
  Object.fromEntries(MODALITIES.map((modality) => [modality, 0])) as ModalityTally;

/**
 * What this course teaches against what it ever asks — plan 63, phase 4.2.
 *
 * The skill coverage report beside it counts exercises by channel and subject. This one
 * counts *facts*: the words a unit's texts introduce and the atoms of the rules it teaches,
 * against the items that name them. It is the only thing that can say "this lesson
 * introduces twenty-four words, six of which no exercise ever asks about, and both of its
 * rules are only ever tested by picking an answer off a list".
 *
 * Every zero is printed. A lesson with no production item at all is the most useful
 * sentence this report can produce, and it is indistinguishable from a missing key if the
 * key is dropped (plan 55 §3.10).
 *
 * The composition walk is its own rather than shared with the skill report: that one needs
 * exercises, this one also needs the lessons whose glossaries introduce the words and the
 * containers whose relations name them. A pure read, nothing stored, no cache — for the
 * same reasons given there.
 */
@QueryHandler(GetAtomCoverageQuery)
export class GetAtomCoverageHandler implements IQueryHandler<
  GetAtomCoverageQuery,
  Result<AtomCoverageResult, ContainerDomainError>
> {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(EXERCISE_AXES)
    private readonly axes: IExerciseAxes,
  ) {}

  async execute(
    query: GetAtomCoverageQuery,
  ): Promise<Result<AtomCoverageResult, ContainerDomainError>> {
    const container = await this.prisma.container.findFirst({
      where: { id: query.containerId, deletedAt: null },
      select: { id: true, title: true, containerType: true },
    });
    if (!container) return Result.fail(ContainerDomainError.CONTAINER_NOT_FOUND);

    const versionId = await this.versionId(query.containerId, query.version);
    if (versionId === null) {
      return Result.ok({
        containerId: container.id,
        containerType: container.containerType,
        title: container.title,
        version: query.version,
        available: false,
        summary: emptySummary(),
        issues: [],
        atoms: [],
        rulesWithoutAtoms: [],
        units: [],
      });
    }

    const whole = await this.report(query.containerId, query.version);

    // Direct children, so a course can name the unit a finding belongs to. Their atom
    // lists are not repeated here: asking about a unit is one request away, and a course
    // of twenty units would otherwise answer with twenty copies of the same atoms.
    const items = await this.prisma.containerItem.findMany({
      where: { containerVersionId: versionId },
      orderBy: [{ position: 'asc' }],
      select: { itemType: true, itemId: true },
    });

    const units: AtomCoverageScope[] = [];
    for (const item of items) {
      if (item.itemType !== 'CONTAINER') continue;
      const child = await this.prisma.container.findFirst({
        where: { id: item.itemId, deletedAt: null },
        select: { id: true, title: true },
      });
      if (!child) continue;
      const childReport = await this.report(child.id, query.version);
      units.push({
        containerId: child.id,
        title: child.title,
        summary: childReport.summary,
        issues: childReport.issues,
      });
    }

    return Result.ok({
      containerId: container.id,
      containerType: container.containerType,
      title: container.title,
      version: query.version,
      available: true,
      summary: whole.summary,
      issues: whole.issues,
      atoms: whole.atoms,
      rulesWithoutAtoms: whole.rulesWithoutAtoms,
      units,
    });
  }

  private async report(
    containerId: string,
    version: AtomCoverageVersionScope,
  ): Promise<{
    summary: AtomCoverageSummary;
    issues: AtomCoverageIssue[];
    atoms: AtomCoverageEntry[];
    rulesWithoutAtoms: Array<{ ruleId: string; title: string }>;
  }> {
    const composition: Composition = {
      containerIds: new Set(),
      lessonIds: new Set(),
      exerciseIds: new Set(),
      ruleIds: new Set(),
    };
    await this.collectContainer(containerId, version, composition, new Set());

    const { wordIds, ruleIds, sources, exampleAtomIds } = await this.introduced(
      composition,
      version,
    );
    const targets = await this.targets(composition);

    // Atoms arrive from two directions and the union is the list: what the scope says it
    // teaches, and what its items actually name. The second can reach outside the first —
    // revision of an earlier unit — and that is reported, not counted as a gap.
    for (const target of targets) {
      if (target.atomType === AtomType.VOCABULARY_ITEM) wordIds.add(target.atomId);
    }

    const [words, grammar] = await Promise.all([
      this.words(wordIds),
      this.grammar(ruleIds, targets, exampleAtomIds),
    ]);
    const { rules, addresses, examples } = grammar;

    const entries: AtomCoverageEntry[] = [];
    for (const word of words) {
      entries.push(
        this.entry(
          {
            atomType: AtomType.VOCABULARY_ITEM,
            atomId: word.id,
            catalogAtomId: null,
            title: word.word,
            track: AtomTrack.LEXIS,
            parentId: null,
            parentTitle: null,
          },
          sources,
          targets,
        ),
      );
    }
    for (const rule of rules.withAtoms) {
      for (const atom of rule.atoms) {
        entries.push(
          this.entry(
            {
              atomType: AtomType.GRAMMAR_RULE_ATOM,
              atomId: atom.id,
              catalogAtomId: addresses.catalogKeyOf(atom.id),
              title: atom.title,
              track: atom.track === 'LEXIS' ? AtomTrack.LEXIS : AtomTrack.GRAMMAR,
              parentId: rule.id,
              parentTitle: rule.title,
            },
            // A grammar atom inherits its rule's introduction: the unit introduces the
            // rule, and the atoms are the pieces of it. The alternative — demanding that
            // every atom be named in a text span — would report a freshly cut rule as
            // teaching nothing.
            sources,
            grammar.targets,
            rule.id,
            examples.has(atom.id) || examples.has(addresses.catalogKeyOf(atom.id) ?? ''),
          ),
        );
      }
    }
    for (const atom of grammar.catalogOnly) {
      entries.push(
        this.entry(
          {
            atomType: AtomType.GRAMMAR_RULE_ATOM,
            atomId: atom.id,
            catalogAtomId: atom.id,
            title: atom.title,
            track: AtomTrack.GRAMMAR,
            parentId: null,
            parentTitle: null,
          },
          sources,
          grammar.targets,
          undefined,
          examples.has(atom.id),
        ),
      );
    }

    entries.sort(worstFirst);

    const summary = summarise(entries, composition, targets);
    const issues = issuesOf(entries, summary, rules.withoutAtoms);

    return { summary, issues, atoms: entries, rulesWithoutAtoms: rules.withoutAtoms };
  }

  private entry(
    atom: {
      atomType: AtomType;
      atomId: string;
      catalogAtomId: string | null;
      title: string;
      track: AtomTrack;
      parentId: string | null;
      parentTitle: string | null;
    },
    sources: Sources,
    targets: ResolvedTarget[],
    /** Grammar atoms are introduced through their rule, so that is the key to look up. */
    sourceKey?: string,
    isExample = false,
  ): AtomCoverageEntry {
    const mine = onePerItem(
      targets.filter(
        (target) =>
          target.atomType === atom.atomType &&
          (target.atomId === atom.atomId ||
            (target.catalogKey !== undefined && target.catalogKey === atom.catalogAtomId)),
      ),
    );
    const byModality = EMPTY_TALLY();
    const exercises = new Set<string>();
    let focusItems = 0;
    let contextItems = 0;

    for (const target of mine) {
      exercises.add(target.exerciseId);
      if (target.role === TargetRole.FOCUS) {
        focusItems += 1;
        byModality[target.modality] += 1;
      } else {
        contextItems += 1;
      }
    }

    return {
      atomType: atom.atomType,
      atomId: atom.atomId,
      catalogAtomId: atom.catalogAtomId,
      title: atom.title,
      track: atom.track,
      parentId: atom.parentId,
      parentTitle: atom.parentTitle,
      introducedBy: [...(sources.introduced.get(sourceKey ?? atom.atomId) ?? [])],
      occursIn: [
        ...(sources.occurs.get(sourceKey ?? atom.atomId) ?? []),
        ...(isExample ? (['text_example'] as const) : []),
      ],
      exercises: exercises.size,
      focusItems,
      contextItems,
      byModality,
    };
  }

  /**
   * Which version of a container this scope means — the same rule as the skill report,
   * fallback included: a module nobody has touched has no draft of its own, and without
   * the fallback every one of them would report a course that introduces nothing.
   */
  private async versionId(
    containerId: string,
    version: AtomCoverageVersionScope,
  ): Promise<string | null> {
    const container = await this.prisma.container.findFirst({
      where: { id: containerId, deletedAt: null },
      select: { currentPublishedVersionId: true },
    });
    if (!container) return null;
    if (version === 'published') return container.currentPublishedVersionId;

    const draft = await this.prisma.containerVersion.findFirst({
      where: { containerId, status: 'DRAFT' },
      orderBy: [{ versionNumber: 'desc' }],
      select: { id: true },
    });
    return draft?.id ?? container.currentPublishedVersionId;
  }

  private async collectContainer(
    containerId: string,
    version: AtomCoverageVersionScope,
    into: Composition,
    visited: Set<string>,
  ): Promise<void> {
    if (visited.has(containerId)) return;
    visited.add(containerId);
    into.containerIds.add(containerId);

    const versionId = await this.versionId(containerId, version);
    if (versionId === null) return;

    const items = await this.prisma.containerItem.findMany({
      where: { containerVersionId: versionId },
      select: { itemType: true, itemId: true },
    });

    for (const item of items) {
      if (item.itemType === 'CONTAINER') {
        await this.collectContainer(item.itemId, version, into, visited);
      } else if (item.itemType === 'EXERCISE') {
        into.exerciseIds.add(item.itemId);
      } else if (item.itemType === 'LESSON') {
        into.lessonIds.add(item.itemId);
      } else if (item.itemType === 'GRAMMAR_RULE') {
        into.ruleIds.add(item.itemId);
      }
    }
  }

  /**
   * The atoms the scope teaches, and where it says so.
   *
   * The lesson variants are read once, for three things at once: the exercises bolted onto
   * them (listening stages and the video question, which the skill report also counts),
   * the glossary marks, and the text spans. Reading them three times would be three walks
   * of the same rows.
   */
  private async introduced(
    composition: Composition,
    version: AtomCoverageVersionScope,
  ): Promise<{
    wordIds: Set<string>;
    ruleIds: Set<string>;
    sources: Sources;
    /** Atoms the scope's texts show, as written: a course atom's uuid or a catalogue key. */
    exampleAtomIds: string[];
  }> {
    const wordIds = new Set<string>();
    const ruleIds = new Set<string>();
    const sources: Sources = { introduced: new Map(), occurs: new Map() };
    const note = (id: string, source: AtomIntroductionSource): void =>
      addTo(sources.introduced, id, source);

    for (const ruleId of composition.ruleIds) {
      ruleIds.add(ruleId);
      note(ruleId, 'placed');
    }

    const lessonIds = [...composition.lessonIds];
    const variants =
      lessonIds.length === 0
        ? []
        : await this.prisma.lessonContentVariant.findMany({
            where: {
              lessonId: { in: lessonIds },
              deletedAt: null,
              ...(version === 'published' ? { status: 'PUBLISHED' } : {}),
            },
            select: {
              listeningStages: { select: { exerciseId: true } },
              videoQuestion: { select: { exerciseId: true } },
              glossaryMarks: { select: { vocabularyItemId: true } },
              textSpans: { select: { kind: true, refId: true } },
            },
          });

    for (const variant of variants) {
      for (const stage of variant.listeningStages) composition.exerciseIds.add(stage.exerciseId);
      if (variant.videoQuestion) composition.exerciseIds.add(variant.videoQuestion.exerciseId);

      for (const mark of variant.glossaryMarks) {
        wordIds.add(mark.vocabularyItemId);
        note(mark.vocabularyItemId, 'glossary');
      }
      for (const span of variant.textSpans) {
        if (span.refId === null) continue;
        if (span.kind === 'VOCAB') {
          wordIds.add(span.refId);
          note(span.refId, 'text_span');
        } else if (span.kind === 'GRAMMAR') {
          // An example of the rule, not its explanation.
          ruleIds.add(span.refId);
          addTo(sources.occurs, span.refId, 'text_span');
        }
      }
    }

    // What an author stated outright, at either level: a unit introduces a word, or the
    // lesson inside it does. Both are the same claim about the same scope.
    const relations = await this.prisma.contentRelation.findMany({
      where: {
        relationKind: 'INTRODUCES',
        targetType: { in: ['VOCABULARY_ITEM', 'GRAMMAR_RULE'] },
        OR: [
          { sourceType: 'CONTAINER', sourceId: { in: [...composition.containerIds] } },
          ...(lessonIds.length === 0
            ? []
            : [{ sourceType: 'LESSON' as const, sourceId: { in: lessonIds } }]),
        ],
      },
      select: { targetType: true, targetId: true },
    });

    for (const relation of relations) {
      if (relation.targetType === 'VOCABULARY_ITEM') wordIds.add(relation.targetId);
      else ruleIds.add(relation.targetId);
      note(relation.targetId, 'relation');
    }

    // A rule whose drills sit here is listed even when it is taught elsewhere: which atom each
    // drill is about is exactly what nobody may have said.
    const exerciseIds = [...composition.exerciseIds];
    const pool =
      exerciseIds.length === 0
        ? []
        : await this.prisma.grammarRuleExercisePool.findMany({
            where: { exerciseId: { in: exerciseIds } },
            select: { grammarRuleId: true },
          });
    for (const entry of pool) {
      ruleIds.add(entry.grammarRuleId);
      addTo(sources.occurs, entry.grammarRuleId, 'exercise_pool');
    }

    const examples =
      lessonIds.length === 0
        ? []
        : await this.prisma.lessonGrammarExample.findMany({
            where: { lessonId: { in: lessonIds } },
            select: { atomId: true },
          });

    return {
      wordIds,
      ruleIds,
      sources,
      exampleAtomIds: [...new Set(examples.map((example) => example.atomId))],
    };
  }

  /** Targets of the scope's exercises, each carrying the modality of the exercise it sits in. */
  private async targets(composition: Composition): Promise<ResolvedTarget[]> {
    const exerciseIds = [...composition.exerciseIds];
    if (exerciseIds.length === 0) return [];

    // The author's rows, and the ones a document makes by itself (plan 69, Q1-B): a dictionary
    // row of an inflection table practises its word whether or not anyone wrote that down.
    const [explicit, derivedRows] = await Promise.all([
      this.prisma.exerciseItemTarget.findMany({
        where: { exerciseId: { in: exerciseIds }, atomType: { not: 'SPEECH_TASK' } },
        select: { exerciseId: true, itemKey: true, atomType: true, atomId: true, role: true },
      }),
      derivedTargetRows(this.prisma, exerciseIds, 'live'),
    ]);
    const rows = withDerived(explicit, derivedRows);
    if (rows.length === 0) return [];

    const derived = await this.axes.forExercises(exerciseIds, 'live');

    return rows.map((row) => ({
      exerciseId: row.exerciseId,
      itemKey: row.itemKey,
      atomType: ATOM_TYPE_OF_ROW[row.atomType],
      atomId: row.atomId,
      role: row.role === 'FOCUS' ? TargetRole.FOCUS : TargetRole.CONTEXT,
      // `unknown` where the axis table has no judgement about the template — the honest
      // gap, and never folded into one of the three real modalities.
      modality: derived.get(row.exerciseId)?.modality ?? 'unknown',
    }));
  }

  private async words(ids: Set<string>): Promise<Array<{ id: string; word: string }>> {
    if (ids.size === 0) return [];
    return this.prisma.vocabularyItem.findMany({
      where: { id: { in: [...ids] }, deletedAt: null },
      select: { id: true, word: true },
      orderBy: { word: 'asc' },
    });
  }

  /**
   * The rules of the scope, where each of their atoms goes, and the targets read through that
   * (plan 101, step 12).
   */
  private async grammar(
    ruleIds: Set<string>,
    targets: ResolvedTarget[],
    exampleAtomIds: readonly string[],
  ): Promise<{
    rules: Awaited<ReturnType<GetAtomCoverageHandler['rules']>>;
    addresses: AtomAddresses;
    targets: ResolvedTarget[];
    /** Catalogue atoms the scope practises or shows and no rule of it is linked to. */
    catalogOnly: Array<{ id: string; title: string }>;
    /** What the texts show: living course atoms by uuid, the rest by catalogue key. */
    examples: Set<string>;
  }> {
    const rules = await this.rules(ruleIds, [
      ...targets.filter((t) => t.atomType === AtomType.GRAMMAR_RULE_ATOM).map((t) => t.atomId),
      ...exampleAtomIds,
    ]);
    const living = new Set(rules.withAtoms.flatMap((rule) => rule.atoms.map((atom) => atom.id)));
    const addresses = await loadAtomAddresses(this.prisma, [
      ...living,
      ...targets.filter((t) => t.atomType === AtomType.GRAMMAR_RULE_ATOM).map((t) => t.atomId),
      ...exampleAtomIds,
    ]);
    const examples = new Set(exampleAtomIds.map((id) => addresses.catalogKeyOf(id) ?? id));

    const resolved = targets.map((target) => {
      if (target.atomType !== AtomType.GRAMMAR_RULE_ATOM || living.has(target.atomId)) return target;
      const catalogKey = addresses.catalogKeyOf(target.atomId);
      return catalogKey === null ? target : { ...target, catalogKey };
    });

    const linked = new Set([...living].map((id) => addresses.catalogKeyOf(id)));
    const unclaimed = new Set(
      [
        ...resolved.flatMap((t) => (t.catalogKey === undefined ? [] : [t.catalogKey])),
        ...[...examples].filter(isCatalogAtomKey),
      ].filter((key) => !linked.has(key)),
    );
    return {
      rules,
      addresses,
      targets: resolved,
      catalogOnly: await this.catalogAtoms(unclaimed),
      examples,
    };
  }

  /** Catalogue atoms named in their own language, as an author's atoms usually are. */
  private async catalogAtoms(keys: Set<string>): Promise<Array<{ id: string; title: string }>> {
    if (keys.size === 0) return [];
    const locales = [...new Set([...keys].flatMap((key) => catalogLocales(languageOf(key))))];
    const rows = await this.prisma.grammarCatalogAtom.findMany({
      where: { id: { in: [...keys] } },
      select: {
        id: true,
        texts: { where: { locale: { in: locales } }, select: { locale: true, title: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      title: pickCatalogText(row.texts, languageOf(row.id))?.title ?? row.id,
    }));
  }

  /**
   * The rules of the scope with their living atoms, plus the rules nobody has cut.
   *
   * Rules behind a named atom are read too: an item or a text can name an atom of a rule this
   * scope never mentions, and leaving the rule unread would leave the atom nameless.
   */
  private async rules(
    ids: Set<string>,
    namedAtomIds: readonly string[],
  ): Promise<{
    withAtoms: Array<{
      id: string;
      title: string;
      atoms: Array<{ id: string; title: string; track: string }>;
    }>;
    withoutAtoms: Array<{ ruleId: string; title: string }>;
  }> {
    // An address may name a catalogue key (plan 101): only a course atom's uuid can be looked up.
    const addressedAtomIds = [...new Set(namedAtomIds)].filter((id) => isUUID(id));

    const extraRuleIds =
      addressedAtomIds.length === 0
        ? []
        : (
            await this.prisma.grammarRuleAtom.findMany({
              where: { id: { in: addressedAtomIds }, deletedAt: null },
              select: { grammarRuleId: true },
            })
          ).map((atom) => atom.grammarRuleId);

    const ruleIds = [...new Set([...ids, ...extraRuleIds])];
    if (ruleIds.length === 0) return { withAtoms: [], withoutAtoms: [] };

    const rules = await this.prisma.grammarRule.findMany({
      where: { id: { in: ruleIds }, deletedAt: null },
      orderBy: { title: 'asc' },
      select: {
        id: true,
        title: true,
        atoms: {
          where: { deletedAt: null },
          orderBy: { position: 'asc' },
          select: { id: true, title: true, track: true },
        },
      },
    });

    return {
      withAtoms: rules.filter((rule) => rule.atoms.length > 0),
      withoutAtoms: rules
        .filter((rule) => rule.atoms.length === 0)
        .map((rule) => ({ ruleId: rule.id, title: rule.title })),
    };
  }
}

/** `nb:passive.s-form` → `nb`. */
const languageOf = (catalogAtomId: string): string => catalogAtomId.split(':')[0];

// Prisma hands back the enum member NAME. A sound target (plan 86, step 8.2) has to stay a
// sound: read as a grammar atom, its `nb:kj` would reach a uuid column in `rules()` and fail
// the whole report. Sounds count towards «addressed» but get no coverage entry yet — the
// report has no row shape for them until the pronunciation course needs one.
const ATOM_TYPE_OF_ROW: Record<string, AtomType> = {
  VOCABULARY_ITEM: AtomType.VOCABULARY_ITEM,
  GRAMMAR_RULE_ATOM: AtomType.GRAMMAR_RULE_ATOM,
  SOUND: AtomType.SOUND,
};

interface Sources {
  introduced: Map<string, Set<AtomIntroductionSource>>;
  occurs: Map<string, Set<AtomOccurrence>>;
}

function addTo<T>(map: Map<string, Set<T>>, id: string, value: T): void {
  const set = map.get(id) ?? new Set<T>();
  set.add(value);
  map.set(id, set);
}

interface ResolvedTarget {
  exerciseId: string;
  itemKey: string | null;
  atomType: AtomType;
  atomId: string;
  /**
   * Set when the address names no living course atom of the scope and leads to the catalogue: it
   * was written there directly, or its course atom is retired. It counts for every atom linked to
   * that key — the learner's answer goes to the same place.
   */
  catalogKey?: string;
  role: TargetRole;
  modality: Modality;
}

/**
 * An item is counted once per atom, as the attempt envelope sends it: it may name the atom both by
 * its uuid and by the catalogue key. `focus` wins.
 */
function onePerItem(targets: readonly ResolvedTarget[]): ResolvedTarget[] {
  const byItem = new Map<string, ResolvedTarget>();
  for (const target of targets) {
    const key = `${target.exerciseId}|${target.itemKey ?? ''}`;
    const kept = byItem.get(key);
    if (kept === undefined || (kept.role !== TargetRole.FOCUS && target.role === TargetRole.FOCUS)) {
      byItem.set(key, target);
    }
  }
  return [...byItem.values()];
}

function emptySummary(): AtomCoverageSummary {
  return {
    introduced: 0,
    introducedByTrack: { [AtomTrack.LEXIS]: 0, [AtomTrack.GRAMMAR]: 0 },
    tested: 0,
    untested: 0,
    contextOnly: 0,
    singleModality: 0,
    practisedElsewhere: 0,
    byModality: EMPTY_TALLY(),
    exercises: 0,
    exercisesAddressed: 0,
  };
}

/** Tested modalities, `unknown` excluded: it is the absence of a judgement, not one. */
function knownModalities(entry: AtomCoverageEntry): Modality[] {
  return MODALITIES.filter((modality) => modality !== 'unknown' && entry.byModality[modality] > 0);
}

/**
 * Worst first, so a report that is too long to read still opens on what to fix: atoms the
 * scope introduces and never tests, then the ones it only requires, then the ones it tests
 * one way, then everything else alphabetically.
 */
function worstFirst(a: AtomCoverageEntry, b: AtomCoverageEntry): number {
  const rank = (entry: AtomCoverageEntry): number => {
    const introduced = entry.introducedBy.length > 0;
    if (introduced && entry.focusItems === 0 && entry.contextItems === 0) return 0;
    if (introduced && entry.focusItems === 0) return 1;
    if (knownModalities(entry).length === 1) return 2;
    return 3;
  };
  const difference = rank(a) - rank(b);
  if (difference !== 0) return difference;
  return a.title.localeCompare(b.title);
}

function summarise(
  entries: AtomCoverageEntry[],
  composition: Composition,
  targets: ResolvedTarget[],
): AtomCoverageSummary {
  const summary = emptySummary();
  summary.exercises = composition.exerciseIds.size;
  summary.exercisesAddressed = new Set(targets.map((target) => target.exerciseId)).size;

  for (const entry of entries) {
    for (const modality of MODALITIES) summary.byModality[modality] += entry.byModality[modality];

    if (entry.introducedBy.length === 0) {
      // Seen in a text and asked by nothing: read, not practised.
      const onlyRead =
        entry.exercises === 0 &&
        entry.occursIn.length > 0 &&
        !entry.occursIn.includes('exercise_pool');
      if (!onlyRead) summary.practisedElsewhere += 1;
      continue;
    }

    summary.introduced += 1;
    summary.introducedByTrack[entry.track] = (summary.introducedByTrack[entry.track] ?? 0) + 1;

    if (entry.focusItems > 0) {
      summary.tested += 1;
      if (knownModalities(entry).length === 1) summary.singleModality += 1;
    } else if (entry.contextItems > 0) {
      summary.contextOnly += 1;
    } else {
      summary.untested += 1;
    }
  }

  return summary;
}

function issuesOf(
  entries: AtomCoverageEntry[],
  summary: AtomCoverageSummary,
  rulesWithoutAtoms: Array<{ ruleId: string; title: string }>,
): AtomCoverageIssue[] {
  const issues: AtomCoverageIssue[] = [];

  // Said first, because it decides how the rest should be read: findings drawn from a
  // catalogue nobody has addressed are findings about the markup, not about the course.
  if (summary.exercises > 0 && summary.exercisesAddressed < summary.exercises) {
    issues.push({
      code: 'scope_unaddressed_exercises',
      severity: summary.exercisesAddressed === 0 ? 'warning' : 'note',
      count: summary.exercises - summary.exercisesAddressed,
      total: summary.exercises,
    });
  }

  for (const entry of entries) {
    if (entry.introducedBy.length === 0) continue;

    if (entry.focusItems === 0 && entry.contextItems === 0) {
      issues.push({ code: 'atom_untested', severity: 'warning', ...name(entry) });
      continue;
    }
    if (entry.focusItems === 0) {
      issues.push({ code: 'atom_context_only', severity: 'note', ...name(entry) });
      continue;
    }

    const known = knownModalities(entry);
    if (known.length === 0) {
      issues.push({ code: 'atom_unknown_modality', severity: 'note', ...name(entry) });
    } else if (known.length === 1) {
      issues.push({
        code: 'atom_single_modality',
        // A word only ever recognised is the finding this whole plan was built to
        // surface; a word only ever produced is a curiosity.
        severity: known[0] === 'recognition' ? 'warning' : 'note',
        modality: known[0],
        ...name(entry),
      });
    }
  }

  for (const rule of rulesWithoutAtoms) {
    issues.push({
      code: 'rule_without_atoms',
      severity: 'note',
      ruleId: rule.ruleId,
      title: rule.title,
    });
  }

  // Printed even when the scope tests nothing at all: "no production here" is true of a
  // unit with no items just as much as of a unit full of them, and a reader who is told
  // only about the second will assume the first was fine.
  if (summary.byModality.production === 0) {
    issues.push({ code: 'scope_no_production', severity: 'warning', count: 0 });
  }

  return issues;
}

function name(entry: AtomCoverageEntry): Pick<AtomCoverageIssue, 'atomType' | 'atomId' | 'title'> {
  return { atomType: entry.atomType, atomId: entry.atomId, title: entry.title };
}
