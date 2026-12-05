import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  SRS_REPOSITORY,
  type ISrsRepository,
} from '../../domain/repositories/srs-repository.interface.js';
import { SRS_LIMITS_POLICY, type ISrsLimitsPolicy } from '../ports/srs-limits-policy.port.js';
import { CLOCK, type IClock } from '../../../../shared/application/ports/clock.port.js';
import { toReplicaCardDto, type VocabularyReplicaEnvelope } from '../dto/srs.dto.js';
import {
  GetVocabularyReplicaQuery,
  REPLICA_CONTENT_TYPES,
} from './get-vocabulary-replica.query.js';

/**
 * The server stays the owner of the schedule: the client recomputes due dates offline only
 * as a preview, its reviews come back through the ordinary review route with their original
 * `reviewedAt`, and the next replica replaces whatever it computed.
 *
 * No word content and no predicted intervals: the client draws words from the lists it has
 * imported and predicts with its own copy of the scheduler. That keeps this one round trip
 * for a learner's whole schedule.
 */
@QueryHandler(GetVocabularyReplicaQuery)
export class GetVocabularyReplicaHandler implements IQueryHandler<
  GetVocabularyReplicaQuery,
  VocabularyReplicaEnvelope
> {
  constructor(
    @Inject(SRS_REPOSITORY) private readonly repo: ISrsRepository,
    @Inject(SRS_LIMITS_POLICY) private readonly limitsPolicy: ISrsLimitsPolicy,
    @Inject(CLOCK) private readonly clock: IClock,
  ) {}

  async execute(query: GetVocabularyReplicaQuery): Promise<VocabularyReplicaEnvelope> {
    const now = this.clock.now();
    // The words' copy keeps the words' budget. The copy of every card is read beside the
    // phone's online numbers — `/srs/due` without a track, the day as a whole — so it carries
    // the same budget, or the quota reads «0 of 200» offline and «30 of 250» online
    // (platform plan 91, 1.8-77).
    const track = query.scope === 'all' ? undefined : 'lexis';
    const [byType, reviewedToday] = await Promise.all([
      Promise.all(
        REPLICA_CONTENT_TYPES[query.scope].map((type) =>
          this.repo.findByUserAndType(query.userId, type),
        ),
      ),
      this.limitsPolicy.getReviewedCount(query.userId, now, track),
    ]);
    // Each type arrives ordered by dueAt; the copy reads as one queue.
    const cards = byType.flat().sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());

    return {
      serverTime: now.toISOString(),
      reviewedToday,
      dailyLimit: this.limitsPolicy.getDailyReviewLimit(track),
      cards: cards.map(toReplicaCardDto),
    };
  }
}
