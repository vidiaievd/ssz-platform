import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { Payer } from '../../../../access/domain/payer.js';
import { periodEndOf } from '../../../../access/domain/refusal.js';
import { AiGateway } from '../../../../gateway/application/ai-gateway.js';
import { soundInventoryLanguages } from '../../../../pronunciation/domain/sound-inventory.js';
import { PRACTICE_VOICE } from '../../practice.capability.js';
import { LearnerMonth } from '../learner-month.js';
import { WordCheckAccessQuery } from './word-check-access.query.js';

export type WordCheckAccessOutcome =
  /** `languages` — the ones whose words can be heard at all. */
  | { status: 'available'; languages: string[] }
  /** `periodEnd` — when the allowance renews, ISO; absent when it will not by itself, or is not known. */
  | { status: 'refused'; reason: 'not_available' | 'pool_empty' | 'learner_limit'; periodEnd?: string }
  /** The gate could not read the payer's policy or tariff. */
  | { status: 'failed'; errorCode: 'gate_unavailable' };

/**
 * Asked before a microphone is shown on a card (plan 106, Р9): the client hides it quietly instead
 * of letting the learner record a take that would be refused. The gate as a call would meet it,
 * then the learner's month at the school; nothing is called, counted or written, and the take
 * itself is checked again.
 */
@QueryHandler(WordCheckAccessQuery)
export class WordCheckAccessHandler implements IQueryHandler<WordCheckAccessQuery, WordCheckAccessOutcome> {
  constructor(
    private readonly gateway: AiGateway,
    private readonly month: LearnerMonth,
  ) {}

  async execute(query: WordCheckAccessQuery): Promise<WordCheckAccessOutcome> {
    const payer: Payer = query.schoolId === null ? { type: 'user', id: query.userId } : { type: 'workspace', id: query.schoolId };
    const standing = await this.gateway.standing(PRACTICE_VOICE.code, payer);
    if (standing.isFail) {
      const failure = standing.error;
      if (failure.kind === 'gate_unavailable') return { status: 'failed', errorCode: 'gate_unavailable' };
      if (failure.kind === 'disabled' || failure.code !== 'quota_exhausted') return { status: 'refused', reason: 'not_available' };
      return { status: 'refused', reason: 'pool_empty', ...periodEndOf(failure.periodEnd) };
    }
    const spent = await this.month.spent(payer, query.userId, query.perLearnerMonthlyCredits);
    if (spent) return { status: 'refused', reason: 'learner_limit', periodEnd: spent.periodEnd };
    return { status: 'available', languages: soundInventoryLanguages() };
  }
}
