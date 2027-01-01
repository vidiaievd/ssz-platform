import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { Result } from '../../../../../shared/kernel/result.js';
import { WORD_CHECK_DOOR, type IWordCheckDoor } from '../../ports/word-check.ports.js';
import { WordCheckPayer } from '../../word-check-payer.js';
import { GetWordCheckAccessQuery } from './get-word-check-access.query.js';

export interface WordCheckAccess {
  available: boolean;
  /** Null when available. */
  reason: 'not_available' | 'pool_empty' | 'learner_limit' | null;
  /** When the credits renew, ISO: hidden until then. Null — available, not known, or not a matter of time. */
  periodEnd: string | null;
  /** The languages whose words are heard; empty when not available. */
  languages: string[];
}

export type WordCheckAccessError =
  | { code: 'PAYER_UNKNOWN' }
  /** ai-service did not answer, or could not read the payer's tariff. */
  | { code: 'ACCESS_UNKNOWN' };

/**
 * Whether the learner's take of a word would be heard now (plan 106, К3) — asked before a
 * microphone is shown. «Not known» is an error, not a no: the client hides the microphone and asks
 * again later, rather than until a date nobody named.
 */
@QueryHandler(GetWordCheckAccessQuery)
export class GetWordCheckAccessHandler implements IQueryHandler<GetWordCheckAccessQuery> {
  constructor(
    private readonly payers: WordCheckPayer,
    @Inject(WORD_CHECK_DOOR) private readonly door: IWordCheckDoor,
  ) {}

  async execute({ userId }: GetWordCheckAccessQuery): Promise<Result<WordCheckAccess, WordCheckAccessError>> {
    const terms = await this.payers.termsFor(userId);
    if (terms.isFail) return Result.fail({ code: 'PAYER_UNKNOWN' });
    const asked = await this.door.standing({ userId, ...terms.value });
    if (asked.isFail || asked.value.status === 'failed') return Result.fail({ code: 'ACCESS_UNKNOWN' });
    const standing = asked.value;
    return Result.ok(
      standing.status === 'available'
        ? { available: true, reason: null, periodEnd: null, languages: standing.languages }
        : { available: false, reason: standing.reason, periodEnd: standing.periodEnd ?? null, languages: [] },
    );
  }
}
