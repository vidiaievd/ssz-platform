import { Inject, Injectable } from '@nestjs/common';
import { SRS_REPOSITORY, type ISrsRepository } from '../../domain/repositories/srs-repository.interface.js';
import type { ReviewCard } from '../../domain/entities/review-card.entity.js';
import { SRS_SCHEDULER, type ISrsScheduler } from '../ports/srs-scheduler.port.js';
import {
  CONTENT_CLIENT,
  ContentClientError,
  type GrammarRulePoolRef,
  type IContentClient,
} from '../../../../shared/application/ports/content-client.port.js';
import { Result } from '../../../../shared/kernel/result.js';
import {
  grammarDueReasons,
  orderReviewPool,
  summariseRule,
  type GrammarDueReason,
  type GrammarPoolSummary,
  type GrammarRuleCards,
} from './grammar-rule-review.policy.js';

// Plan 21 §2.2 — there is no GRAMMAR_RULE SRS card type; mastery is derived on read from the
// cards of the rule's atoms, or of its pool's exercises when it has none (`summariseRule`).
export const GRAMMAR_RULE_MASTERY_THRESHOLD = 0.8;

export type GrammarRuleMasteryStatus = 'NOT_STARTED' | 'LEARNING' | 'MASTERED';

export interface GrammarRuleMasteryDto {
  grammarRuleId: string;
  poolSize: number;
  introducedCount: number;
  averageRetrievability: number;
  masteredCount: number;
  status: GrammarRuleMasteryStatus;
}

/** What the practice tab knows about one rule (plan 05 step 7). */
export interface GrammarRuleReviewStateDto {
  grammarRuleId: string;
  poolSize: number;
  introducedCount: number;
  averageRetrievability: number;
  lastPracticedAt: string | null;
  strugglingCount: number;
  dueReasons: GrammarDueReason[];
}

export interface DueGrammarRuleDto extends GrammarRuleReviewStateDto {
  /** The unit (top-level module) the rule sits in; null when directly under the course. */
  moduleId: string | null;
}

export interface DueGrammarRulesDto {
  courseId: string;
  /** Lowest mastery first. */
  rules: DueGrammarRuleDto[];
}

export interface GrammarRuleReviewDto extends GrammarRuleReviewStateDto {
  /** Exercise ids to run, at most eight: lapsed first, then the longest unpractised. */
  reviewPool: string[];
}

@Injectable()
export class GrammarRuleMasteryService {
  constructor(
    @Inject(CONTENT_CLIENT) private readonly contentClient: IContentClient,
    @Inject(SRS_REPOSITORY) private readonly srsRepo: ISrsRepository,
    @Inject(SRS_SCHEDULER) private readonly scheduler: ISrsScheduler,
  ) {}

  async getMastery(
    userId: string,
    grammarRuleId: string,
    now: Date,
  ): Promise<Result<GrammarRuleMasteryDto, ContentClientError>> {
    const poolResult = await this.contentClient.getGrammarRulePool(grammarRuleId);
    if (poolResult.isFail) return Result.fail(poolResult.error);

    const pool = poolResult.value;
    const summary = this.summarise(pool, await this.cardsOf(userId, [pool]), now);
    const status: GrammarRuleMasteryStatus = !summary.started
      ? 'NOT_STARTED'
      : summary.averageRetrievability >= GRAMMAR_RULE_MASTERY_THRESHOLD
        ? 'MASTERED'
        : 'LEARNING';

    return Result.ok({
      grammarRuleId,
      poolSize: summary.poolSize,
      introducedCount: summary.introducedCount,
      averageRetrievability: summary.averageRetrievability,
      masteredCount: summary.masteredCount,
      status,
    });
  }

  /** One rule's state and the exercises its review runs. */
  async getReview(
    userId: string,
    grammarRuleId: string,
    now: Date,
  ): Promise<Result<GrammarRuleReviewDto, ContentClientError>> {
    const poolResult = await this.contentClient.getGrammarRulePool(grammarRuleId);
    if (poolResult.isFail) return Result.fail(poolResult.error);

    const pool = poolResult.value;
    const cards = await this.cardsOf(userId, [pool]);

    return Result.ok({
      ...this.toState(grammarRuleId, this.summarise(pool, cards, now), now),
      reviewPool: orderReviewPool(pool.exerciseIds, cards.exerciseCards),
    });
  }

  /**
   * The course's rules that are due for review. One pool request per rule (pools are
   * read in parallel); the cards of all of them are read at once.
   */
  async getDueForCourse(
    userId: string,
    courseId: string,
    now: Date,
  ): Promise<Result<DueGrammarRulesDto, ContentClientError>> {
    const leafResult = await this.contentClient.getCourseLeafItems(courseId);
    if (leafResult.isFail) return Result.fail(leafResult.error);

    const rules = leafResult.value.filter((leaf) => leaf.ref.type === 'GRAMMAR_RULE');
    const pools = await Promise.all(
      rules.map((rule) => this.contentClient.getGrammarRulePool(rule.ref.id)),
    );
    const failed = pools.find((pool) => pool.isFail);
    if (failed) return Result.fail(failed.error);

    const cards = await this.cardsOf(userId, pools.map((pool) => pool.value));

    const due: DueGrammarRuleDto[] = [];
    rules.forEach((rule, index) => {
      const state = this.toState(rule.ref.id, this.summarise(pools[index].value, cards, now), now);
      if (state.dueReasons.length > 0) due.push({ ...state, moduleId: rule.moduleId });
    });
    due.sort((a, b) => a.averageRetrievability - b.averageRetrievability);

    return Result.ok({ courseId, rules: due });
  }

  private async cardsOf(userId: string, pools: GrammarRulePoolRef[]): Promise<GrammarRuleCards> {
    const exerciseIds = [...new Set(pools.flatMap((pool) => pool.exerciseIds))];
    const atomIds = [...new Set(pools.flatMap((pool) => pool.atoms.map((atom) => atom.atomId)))];
    const [exercises, gaps, atomCards] = await Promise.all([
      this.srsRepo.findByUserAndContents(userId, 'EXERCISE', exerciseIds),
      this.srsRepo.findGapCardsOfExercises(userId, exerciseIds),
      this.srsRepo.findByUserAndContents(userId, 'GRAMMAR_ATOM', atomIds),
    ]);
    return { exerciseCards: [...exercises, ...gaps], atomCards };
  }

  private summarise(pool: GrammarRulePoolRef, cards: GrammarRuleCards, now: Date): GrammarPoolSummary {
    return summariseRule(
      pool,
      cards,
      (card) => this.scheduler.getRetrievability(card, now),
      GRAMMAR_RULE_MASTERY_THRESHOLD,
    );
  }

  private toState(
    grammarRuleId: string,
    summary: GrammarPoolSummary,
    now: Date,
  ): GrammarRuleReviewStateDto {
    return {
      grammarRuleId,
      poolSize: summary.poolSize,
      introducedCount: summary.introducedCount,
      averageRetrievability: summary.averageRetrievability,
      lastPracticedAt: summary.lastPracticedAt?.toISOString() ?? null,
      strugglingCount: summary.strugglingCount,
      dueReasons: grammarDueReasons(summary, now),
    };
  }
}
